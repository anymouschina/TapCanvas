// Package haryai relays the image models of HaryAI (https://haryai.com), a third-party
// multi-model API gateway, through the OpenAI Images contract.
package haryai

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"math"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/relay/channel/openai"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/types"
	"github.com/gin-gonic/gin"
)

const (
	ChannelName     = "haryai"
	generationsPath = "/v1/images/generations"
	editsPath       = "/v1/images/edits"
)

var ModelList = []string{
	"dola-seedream-5-5-261028",
	"gemini-nano-banana-3",
	"gemini-nano-banana-2.1",
	"gemini-3.1-flash-image",
	"gpt-image-2.6-sunburst",
	"gpt-image-2.6-flare",
}

// tierPixels is the area an image size tier stands for. 4K is capped at 3840x2160,
// the largest area the pixel-sized models accept.
var tierPixels = map[string]float64{
	"1K":   1024 * 1024,
	"1.5K": 1536 * 1536,
	"2K":   2048 * 2048,
	"4K":   3840 * 2160,
}

type Adaptor struct {
	openai.Adaptor
	// formContentType is set when JSON references were turned into an edits upload.
	formContentType string
}

type imagePayload struct {
	Model          string   `json:"model"`
	Prompt         string   `json:"prompt"`
	N              *uint    `json:"n,omitempty"`
	Size           string   `json:"size,omitempty"`
	AspectRatio    string   `json:"aspect_ratio,omitempty"`
	ImageSize      string   `json:"image_size,omitempty"`
	Quality        string   `json:"quality,omitempty"`
	ResponseFormat string   `json:"response_format,omitempty"`
	Watermark      *bool    `json:"watermark,omitempty"`
	Image          []string `json:"image,omitempty"`
}

// NormalizeRoot accepts a base URL with or without a trailing /v1.
func NormalizeRoot(baseURL string) string {
	root := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	return strings.TrimRight(strings.TrimSuffix(root, "/v1"), "/")
}

func isNanoBanana(modelName string) bool { return strings.HasPrefix(modelName, "gemini-") }

func isGPTImage(modelName string) bool { return strings.HasPrefix(modelName, "gpt-image-") }

func (a *Adaptor) GetRequestURL(info *relaycommon.RelayInfo) (string, error) {
	root := NormalizeRoot(info.ChannelBaseUrl)
	switch {
	case info.RelayMode == relayconstant.RelayModeImagesEdits || a.formContentType != "":
		return root + editsPath, nil
	case info.RelayMode == relayconstant.RelayModeImagesGenerations:
		return root + generationsPath, nil
	default:
		return "", errors.New("haryai: this channel serves image generation and edits only")
	}
}

func (a *Adaptor) SetupRequestHeader(c *gin.Context, header *http.Header, info *relaycommon.RelayInfo) error {
	if err := a.Adaptor.SetupRequestHeader(c, header, info); err != nil {
		return err
	}
	if a.formContentType != "" {
		header.Set("Content-Type", a.formContentType)
	}
	return nil
}

func (a *Adaptor) ConvertImageRequest(c *gin.Context, info *relaycommon.RelayInfo, request dto.ImageRequest) (any, error) {
	modelName := strings.TrimSpace(info.UpstreamModelName)
	if modelName == "" {
		modelName = strings.TrimSpace(request.Model)
	}
	if info.RelayMode == relayconstant.RelayModeImagesEdits &&
		strings.HasPrefix(c.Request.Header.Get("Content-Type"), "multipart/form-data") {
		request.Model = modelName
		return a.Adaptor.ConvertImageRequest(c, info, request)
	}

	if strings.TrimSpace(request.Prompt) == "" {
		return nil, errors.New("haryai: prompt is required")
	}
	if request.Mask != nil {
		return nil, errors.New("haryai: a mask can only be sent as a multipart upload")
	}
	refs, err := references(request)
	if err != nil {
		return nil, err
	}
	if info.RelayMode == relayconstant.RelayModeImagesEdits && len(refs) == 0 {
		return nil, errors.New("haryai: image edits require at least one reference image")
	}

	payload := imagePayload{
		Model:          modelName,
		Prompt:         request.Prompt,
		N:              request.N,
		Quality:        request.Quality,
		ResponseFormat: request.ResponseFormat,
		Watermark:      request.Watermark,
	}
	if isGPTImage(modelName) {
		// GPT-Image always answers with b64_json.
		payload.ResponseFormat = ""
	}
	if err := applySize(&payload, request); err != nil {
		return nil, err
	}
	if len(refs) == 0 {
		return payload, nil
	}
	if !isNanoBanana(modelName) && !isGPTImage(modelName) {
		// Seedream reads references as URLs or data URLs from the JSON body.
		payload.Image = refs
		if info.RelayMode == relayconstant.RelayModeImagesEdits {
			return nil, errors.New("haryai: send JSON references for this model to /v1/images/generations")
		}
		return payload, nil
	}
	return a.editForm(c, payload, refs)
}

func (a *Adaptor) GetModelList() []string { return ModelList }

func (a *Adaptor) GetChannelName() string { return ChannelName }

// applySize maps an aspect ratio with a size tier onto what the model reads: Nano Banana
// takes both as they are, the other models take pixels.
func applySize(payload *imagePayload, request dto.ImageRequest) error {
	size := strings.TrimSpace(request.Size)
	tier := strings.ToUpper(extraString(request, "image_size", "imageSize", "resolution"))
	ratio := extraString(request, "aspect_ratio", "aspectRatio")
	if strings.Contains(size, ":") {
		ratio, size = size, ""
	}
	if isNanoBanana(payload.Model) {
		payload.Size, payload.AspectRatio, payload.ImageSize = size, ratio, tier
		return nil
	}
	if size != "" {
		payload.Size = size
		return nil
	}
	if ratio == "" {
		if tier != "" && isGPTImage(payload.Model) {
			return fmt.Errorf("haryai %s: size tier %s needs an aspect ratio", payload.Model, tier)
		}
		payload.Size = tier
		return nil
	}
	pixels, ok := tierPixels[tier]
	if !ok {
		return fmt.Errorf("haryai %s: aspect ratio %s needs a size tier of 1K, 1.5K, 2K or 4K, got %q", payload.Model, ratio, tier)
	}
	left, right, _ := strings.Cut(ratio, ":")
	w, errW := strconv.ParseFloat(left, 64)
	h, errH := strconv.ParseFloat(right, 64)
	if errW != nil || errH != nil || w <= 0 || h <= 0 {
		return fmt.Errorf("haryai %s: invalid aspect ratio %q", payload.Model, ratio)
	}
	// Rounding down to multiples of 16 keeps the area within the tier.
	side := func(value float64) int { return int(math.Floor(value/16+1e-9)) * 16 }
	payload.Size = fmt.Sprintf("%dx%d", side(math.Sqrt(pixels*w/h)), side(math.Sqrt(pixels*h/w)))
	return nil
}

func references(request dto.ImageRequest) ([]string, error) {
	var refs []string
	if len(request.Image) > 0 && string(request.Image) != "null" {
		var single string
		if common.Unmarshal(request.Image, &single) == nil {
			refs = append(refs, single)
		} else if err := common.Unmarshal(request.Image, &refs); err != nil {
			return nil, errors.New("haryai: image must be a string or a string array")
		}
	}
	for _, image := range request.Images {
		if image.ImageURL == "" {
			return nil, errors.New("haryai: image references need an image_url")
		}
		refs = append(refs, image.ImageURL)
	}
	return refs, nil
}

// editForm uploads JSON references to /v1/images/edits, the only place these models take them.
func (a *Adaptor) editForm(c *gin.Context, payload imagePayload, refs []string) (*bytes.Buffer, error) {
	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)
	fields := [][2]string{
		{"model", payload.Model},
		{"prompt", payload.Prompt},
		{"size", payload.Size},
		{"aspect_ratio", payload.AspectRatio},
		{"image_size", payload.ImageSize},
		{"quality", payload.Quality},
		{"response_format", payload.ResponseFormat},
	}
	if payload.N != nil {
		fields = append(fields, [2]string{"n", strconv.FormatUint(uint64(*payload.N), 10)})
	}
	for _, field := range fields {
		if field[1] == "" {
			continue
		}
		if err := writer.WriteField(field[0], field[1]); err != nil {
			return nil, err
		}
	}

	fieldName := "image"
	if isGPTImage(payload.Model) {
		fieldName = "image[]"
	}
	for i, ref := range refs {
		encoded, mimeType, err := service.GetBase64Data(c, types.NewFileSourceFromData(ref, ""), "haryai image reference")
		if err != nil {
			return nil, fmt.Errorf("haryai: load reference image %d: %w", i+1, err)
		}
		data, err := base64.StdEncoding.DecodeString(encoded)
		if err != nil {
			return nil, fmt.Errorf("haryai: decode reference image %d: %w", i+1, err)
		}
		extension, isImage := strings.CutPrefix(mimeType, "image/")
		if !isImage {
			return nil, fmt.Errorf("haryai: reference %d is %q, not an image", i+1, mimeType)
		}
		header := make(textproto.MIMEHeader)
		header.Set("Content-Disposition", fmt.Sprintf(`form-data; name="%s"; filename="reference-%d.%s"`, fieldName, i+1, extension))
		header.Set("Content-Type", mimeType)
		part, err := writer.CreatePart(header)
		if err != nil {
			return nil, err
		}
		if _, err := part.Write(data); err != nil {
			return nil, err
		}
	}
	if err := writer.Close(); err != nil {
		return nil, err
	}
	a.formContentType = writer.FormDataContentType()
	return body, nil
}

func extraString(request dto.ImageRequest, keys ...string) string {
	for _, key := range keys {
		var value string
		if raw, ok := request.Extra[key]; ok && common.Unmarshal(raw, &value) == nil && strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}
