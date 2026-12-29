package modelhub

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/relay/channel/openai"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/gin-gonic/gin"
)

const (
	ChannelName      = "modelhub"
	defaultBaseURL   = "https://modelhub.cc"
	generationsPath  = "/v1/images/generations"
	compositionsPath = "/v1/images/compositions"
	userAgent        = "TapCanvas-NewAPI-ModelHub/1.0"
)

// ModelList lists curated image models exposed by GET https://modelhub.cc/v1/models.
// Any upstream model ID published in the live catalog is forwarded transparently
// without requiring code changes.
var ModelList = []string{
	"seedream-5.5",
	"gpt-image-2.6-flare",
	"gpt-image-2.6-sunburst",
	"gpt-image-2.5-flare",
	"gpt-image-2.5-sunburst",
	"gpt-image-2",
	"nano-banana-3",
	"nano-banana-2",
}

var imageResolutionTiers = map[string]string{
	"512p":  "512p",
	"1k":    "1k",
	"1.5k":  "1.5k",
	"2k":    "2k",
	"3k":    "3k",
	"4k":    "4k",
	"8k":    "8k",
	"1080p": "1k",
	"1440p": "2k",
	"2160p": "4k",
}

type Adaptor struct {
	openai.Adaptor
	useCompositions bool
}

type imagePayload struct {
	Model          string   `json:"model"`
	Prompt         string   `json:"prompt"`
	Ratio          string   `json:"ratio,omitempty"`
	Resolution     string   `json:"resolution,omitempty"`
	ImageCount     *uint    `json:"image_count,omitempty"`
	Quality        string   `json:"quality,omitempty"`
	Variant        string   `json:"variant,omitempty"`
	ResponseFormat string   `json:"response_format,omitempty"`
	Images         []string `json:"images,omitempty"`
}

func normalizeRoot(baseURL string) string {
	trimmed := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if trimmed == "" {
		return defaultBaseURL
	}
	if strings.HasSuffix(strings.ToLower(trimmed), "/v1") {
		trimmed = strings.TrimRight(trimmed[:len(trimmed)-3], "/")
	}
	if trimmed == "" {
		return defaultBaseURL
	}
	return trimmed
}

func (a *Adaptor) SetupRequestHeader(c *gin.Context, header *http.Header, info *relaycommon.RelayInfo) error {
	if err := a.Adaptor.SetupRequestHeader(c, header, info); err != nil {
		return err
	}
	if header != nil && strings.TrimSpace(header.Get("User-Agent")) == "" {
		header.Set("User-Agent", userAgent)
	}
	return nil
}

func (a *Adaptor) GetRequestURL(info *relaycommon.RelayInfo) (string, error) {
	root := normalizeRoot(info.ChannelBaseUrl)
	switch {
	case info.RelayMode == relayconstant.RelayModeImagesEdits || a.useCompositions:
		return root + compositionsPath, nil
	case info.RelayMode == relayconstant.RelayModeImagesGenerations:
		return root + generationsPath, nil
	default:
		return a.Adaptor.GetRequestURL(info)
	}
}

func (a *Adaptor) ConvertImageRequest(c *gin.Context, info *relaycommon.RelayInfo, request dto.ImageRequest) (any, error) {
	if info.RelayMode != relayconstant.RelayModeImagesGenerations &&
		info.RelayMode != relayconstant.RelayModeImagesEdits {
		return nil, errors.New("modelhub only supports OpenAI image generation and edit requests")
	}

	modelName := strings.TrimSpace(info.UpstreamModelName)
	if modelName == "" {
		modelName = strings.TrimSpace(request.Model)
	}
	if modelName == "" {
		return nil, errors.New("modelhub: model is required")
	}
	prompt := strings.TrimSpace(request.Prompt)
	if prompt == "" {
		return nil, errors.New("modelhub: prompt is required")
	}

	if info.RelayMode == relayconstant.RelayModeImagesEdits &&
		c != nil && c.Request != nil &&
		strings.Contains(strings.ToLower(c.Request.Header.Get("Content-Type")), "multipart/form-data") {
		request.Model = modelName
		request.Prompt = prompt
		return a.Adaptor.ConvertImageRequest(c, info, request)
	}

	responseFormat := strings.ToLower(strings.TrimSpace(request.ResponseFormat))
	if responseFormat != "" && responseFormat != "url" && responseFormat != "b64_json" {
		return nil, fmt.Errorf("modelhub: response_format must be url or b64_json, got %q", responseFormat)
	}

	refs, err := collectImageReferences(request)
	if err != nil {
		return nil, err
	}
	if info.RelayMode == relayconstant.RelayModeImagesEdits && len(refs) == 0 {
		return nil, errors.New("modelhub: image edits require at least one reference image")
	}
	if len(refs) > 0 && info.RelayMode == relayconstant.RelayModeImagesGenerations {
		// Route generation calls that include reference images to /v1/images/compositions
		// without mutating shared info.RelayMode across channel retries.
		a.useCompositions = true
	}

	ratio, resolution := resolveImageRatioAndResolution(request)
	quality := strings.TrimSpace(request.Quality)
	if quality == "" {
		quality = firstExtraString(request.Extra, "detail_level", "quality")
	}

	payload := imagePayload{
		Model:          modelName,
		Prompt:         prompt,
		Ratio:          ratio,
		Resolution:     resolution,
		ImageCount:     request.N,
		Quality:        quality,
		Variant:        firstExtraString(request.Extra, "variant"),
		ResponseFormat: responseFormat,
	}
	if len(refs) > 0 {
		payload.Images = refs
	}
	return payload, nil
}

func (a *Adaptor) GetModelList() []string { return ModelList }

func (a *Adaptor) GetChannelName() string { return ChannelName }

func resolveImageRatioAndResolution(request dto.ImageRequest) (string, string) {
	ratio := firstExtraString(request.Extra, "ratio", "aspect_ratio", "aspectRatio")
	resolution := normalizeImageResolution(firstExtraString(request.Extra, "resolution", "image_size", "imageSize"))

	size := strings.TrimSpace(request.Size)
	if size == "" {
		return ratio, resolution
	}
	lowerSize := strings.ToLower(size)
	if tier, ok := imageResolutionTiers[lowerSize]; ok {
		if resolution == "" {
			resolution = tier
		}
		return ratio, resolution
	}
	if lowerSize == "auto" || strings.Contains(lowerSize, ":") {
		if ratio == "" {
			ratio = lowerSize
		}
		return ratio, resolution
	}
	if derivedRatio, ok := pixelSizeToImageRatio(lowerSize); ok && ratio == "" {
		ratio = derivedRatio
	}
	return ratio, resolution
}

func normalizeImageResolution(value string) string {
	lower := strings.ToLower(strings.TrimSpace(value))
	if lower == "" {
		return ""
	}
	if mapped, ok := imageResolutionTiers[lower]; ok {
		return mapped
	}
	return lower
}

func pixelSizeToImageRatio(size string) (string, bool) {
	parts := strings.Split(size, "x")
	if len(parts) != 2 {
		return "", false
	}
	w, errW := strconv.Atoi(strings.TrimSpace(parts[0]))
	h, errH := strconv.Atoi(strings.TrimSpace(parts[1]))
	if errW != nil || errH != nil || w <= 0 || h <= 0 {
		return "", false
	}
	target := float64(w) / float64(h)
	candidates := []struct {
		label string
		ratio float64
	}{
		{"1:1", 1.0},
		{"16:9", 16.0 / 9.0},
		{"9:16", 9.0 / 16.0},
		{"4:3", 4.0 / 3.0},
		{"3:4", 3.0 / 4.0},
		{"3:2", 3.0 / 2.0},
		{"2:3", 2.0 / 3.0},
		{"5:4", 5.0 / 4.0},
		{"4:5", 4.0 / 5.0},
		{"21:9", 21.0 / 9.0},
		{"2:1", 2.0},
		{"1:2", 0.5},
	}
	bestLabel := ""
	bestDiff := math.Inf(1)
	bestRatio := 1.0
	for _, candidate := range candidates {
		diff := math.Abs(target - candidate.ratio)
		if diff < bestDiff {
			bestDiff = diff
			bestLabel = candidate.label
			bestRatio = candidate.ratio
		}
	}
	if bestLabel != "" && bestDiff/bestRatio <= 0.03 {
		return bestLabel, true
	}
	return "", false
}

func collectImageReferences(request dto.ImageRequest) ([]string, error) {
	refs := make([]string, 0, 1+len(request.Images))
	appendUnique := func(value string) {
		trimmed := strings.TrimSpace(value)
		if trimmed == "" {
			return
		}
		for _, existing := range refs {
			if existing == trimmed {
				return
			}
		}
		refs = append(refs, trimmed)
	}

	if len(request.Image) > 0 && string(request.Image) != "null" {
		var single string
		if common.Unmarshal(request.Image, &single) == nil {
			appendUnique(single)
		} else {
			var list []string
			if err := common.Unmarshal(request.Image, &list); err != nil {
				return nil, errors.New("modelhub: image must be a string or string array")
			}
			for _, item := range list {
				appendUnique(item)
			}
		}
	}

	for _, ref := range request.Images {
		if strings.TrimSpace(ref.FileID) != "" && strings.TrimSpace(ref.ImageURL) == "" {
			return nil, errors.New("modelhub: image references must use image_url rather than file_id")
		}
		appendUnique(ref.ImageURL)
	}

	return refs, nil
}

func firstExtraString(extra map[string]json.RawMessage, keys ...string) string {
	for _, key := range keys {
		raw, ok := extra[key]
		if !ok || len(raw) == 0 || string(raw) == "null" {
			continue
		}
		var value string
		if common.Unmarshal(raw, &value) == nil {
			if trimmed := strings.TrimSpace(value); trimmed != "" {
				return trimmed
			}
		}
	}
	return ""
}
