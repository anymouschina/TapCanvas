package wanyou

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/relay/channel/openai"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/gin-gonic/gin"
)

const (
	ChannelName     = "wanyou"
	defaultBaseURL  = "https://lxmone.xyz"
	generationsPath = "/v1/images/generations"
	editsPath       = "/v1/images/edits"
)

// ModelList lists curated flagship image models available on lxmone.xyz.
// Additional models published in https://lxmone.xyz/api/v1/docs/model-catalog
// are forwarded transparently without requiring code changes.
var ModelList = []string{
	"gpt-image-2",
	"gpt-image-2.5",
	"gpt-image-2.6",
	"seedream-5.0-pro",
	"nano-banana-3",
	"grok-imagine-image-2.0",
	"Midjourney-v8.2",
}

type Adaptor struct {
	openai.Adaptor
}

type imagePayload struct {
	Model             string          `json:"model"`
	Prompt            string          `json:"prompt"`
	N                 *uint           `json:"n,omitempty"`
	Size              string          `json:"size,omitempty"`
	Quality           string          `json:"quality,omitempty"`
	ResponseFormat    string          `json:"response_format,omitempty"`
	AspectRatio       string          `json:"aspect_ratio,omitempty"`
	Resolution        string          `json:"resolution,omitempty"`
	Background        json.RawMessage `json:"background,omitempty"`
	OutputFormat      json.RawMessage `json:"output_format,omitempty"`
	OutputCompression json.RawMessage `json:"output_compression,omitempty"`
	Watermark         *bool           `json:"watermark,omitempty"`
	Image             []string        `json:"image,omitempty"`
	Images            []string        `json:"images,omitempty"`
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

func (a *Adaptor) GetRequestURL(info *relaycommon.RelayInfo) (string, error) {
	root := normalizeRoot(info.ChannelBaseUrl)
	switch info.RelayMode {
	case relayconstant.RelayModeImagesGenerations:
		return root + generationsPath, nil
	case relayconstant.RelayModeImagesEdits:
		return root + editsPath, nil
	default:
		return a.Adaptor.GetRequestURL(info)
	}
}

func (a *Adaptor) ConvertImageRequest(c *gin.Context, info *relaycommon.RelayInfo, request dto.ImageRequest) (any, error) {
	if info.RelayMode != relayconstant.RelayModeImagesGenerations &&
		info.RelayMode != relayconstant.RelayModeImagesEdits {
		return nil, errors.New("wanyou only supports OpenAI image generation and edit requests")
	}

	modelName := strings.TrimSpace(info.UpstreamModelName)
	if modelName == "" {
		modelName = strings.TrimSpace(request.Model)
	}
	if modelName == "" {
		return nil, errors.New("wanyou: model is required")
	}
	prompt := strings.TrimSpace(request.Prompt)
	if prompt == "" {
		return nil, errors.New("wanyou: prompt is required")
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
		return nil, fmt.Errorf("wanyou: response_format must be url or b64_json, got %q", responseFormat)
	}

	refs, err := collectImageReferences(request)
	if err != nil {
		return nil, err
	}
	if info.RelayMode == relayconstant.RelayModeImagesEdits && len(refs) == 0 {
		return nil, errors.New("wanyou: image edits require at least one reference image")
	}

	payload := imagePayload{
		Model:             modelName,
		Prompt:            prompt,
		N:                 request.N,
		Size:              strings.TrimSpace(request.Size),
		Quality:           strings.TrimSpace(request.Quality),
		ResponseFormat:    responseFormat,
		AspectRatio:       firstExtraString(request.Extra, "aspect_ratio", "aspectRatio", "ratio"),
		Resolution:        firstExtraString(request.Extra, "resolution", "image_size", "imageSize"),
		Background:        request.Background,
		OutputFormat:      request.OutputFormat,
		OutputCompression: request.OutputCompression,
		Watermark:         request.Watermark,
	}
	if len(refs) > 0 {
		payload.Image = refs
		payload.Images = refs
	}
	return payload, nil
}

func (a *Adaptor) GetModelList() []string { return ModelList }

func (a *Adaptor) GetChannelName() string { return ChannelName }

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
				return nil, errors.New("wanyou: image must be a string or string array")
			}
			for _, item := range list {
				appendUnique(item)
			}
		}
	}

	for _, ref := range request.Images {
		if strings.TrimSpace(ref.FileID) != "" && strings.TrimSpace(ref.ImageURL) == "" {
			return nil, errors.New("wanyou: image references must use image_url rather than file_id")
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
