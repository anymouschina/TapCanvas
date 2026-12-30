// Package imagineart relays ImagineArt (https://api.imagine.art) image
// generation through the OpenAI Images contract. ImagineArt generations are
// asynchronous (submit, then poll the generation status), so DoRequest
// sync-wraps that cycle and DoResponse emits the usual image response.
// Async video lives in relay/channel/task/imagineart.
package imagineart

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/relay/channel"
	"github.com/QuantumNous/new-api/relay/channel/openai"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/types"
	"github.com/gin-gonic/gin"
)

const (
	ChannelName = "imagineart"

	defaultBaseURL = "https://api.imagine.art"
	submitPath     = "/v1/image/generate"
	statusPath     = "/v1/generations/%s/status"
)

// ModelList is the curated set of ImagineArt's own image models. Any other
// model ID from the public catalog (GET /v1/models) configured on the channel
// is forwarded with the inputs the client supplied; ImagineArt validates it.
var ModelList = []string{
	"imagineart-2.0",
	"imagineart-2.0-edit",
	"imagineart-1.5-pro",
	"imagineart-1.5",
}

var (
	// Poll timing follows the ImagineArt docs: image generations are polled
	// about every 3 seconds and given up on after about 10 minutes.
	pollInterval = 3 * time.Second
	pollTimeout  = 10 * time.Minute
)

type imageSpec struct {
	// ratios is ordered so nearestRatio tie-breaks are deterministic:
	// on an exact tie the earlier ratio wins.
	ratios   []string
	style    bool
	maxRefs  int
	needRefs bool
}

func (s imageSpec) supportsRatio(ratio string) bool {
	for _, candidate := range s.ratios {
		if candidate == ratio {
			return true
		}
	}
	return false
}

func ratioSet(ratios ...string) map[string]struct{} {
	set := make(map[string]struct{}, len(ratios))
	for _, ratio := range ratios {
		set[ratio] = struct{}{}
	}
	return set
}

// Input limits below are from the public catalog at
// GET https://api.imagine.art/v1/models, checked 2026-12-29.
var imageSpecs = map[string]imageSpec{
	"imagineart-2.0": {
		ratios: []string{"1:1", "9:16", "16:9", "4:3", "3:4", "2:3", "3:2", "21:9", "4:5", "5:4"},
	},
	"imagineart-2.0-edit": {
		ratios:   []string{"auto", "1:1", "9:16", "16:9", "4:3", "3:4", "2:3", "3:2", "21:9", "4:5", "5:4"},
		maxRefs:  3,
		needRefs: true,
	},
	"imagineart-1.5-pro": {
		ratios: []string{"1:1", "9:16", "16:9", "4:3", "3:4", "1:3", "3:1", "2:3", "3:2"},
		style:  true,
	},
	"imagineart-1.5": {
		ratios: []string{"1:1", "9:16", "16:9", "4:3", "3:4", "1:3", "3:1", "2:3", "3:2"},
		style:  true,
	},
}

var imageStyles = ratioSet(
	"grain", "silver", "golden", "arctic", "vivid", "monochrome", "midnight",
	"symmetry", "sunbaked", "dust", "polished", "dread", "bleached", "graphic",
	"neon", "honey", "shadow", "crystal", "kodak", "mist",
)

type Adaptor struct {
	openai.Adaptor
}

// NormalizeRoot accepts a base URL with or without a trailing /v1.
func NormalizeRoot(baseURL string) string {
	root := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if root == "" {
		return defaultBaseURL
	}
	return strings.TrimRight(strings.TrimSuffix(root, "/v1"), "/")
}

func (a *Adaptor) GetRequestURL(info *relaycommon.RelayInfo) (string, error) {
	if info.RelayMode == relayconstant.RelayModeImagesGenerations ||
		info.RelayMode == relayconstant.RelayModeImagesEdits {
		return NormalizeRoot(info.ChannelBaseUrl) + submitPath, nil
	}
	return "", errors.New("imagineart: this channel serves image generation and edits only; use the task protocol for video")
}

func (a *Adaptor) SetupRequestHeader(c *gin.Context, header *http.Header, info *relaycommon.RelayInfo) error {
	channel.SetupApiRequestHeader(info, c, header)
	header.Set("Authorization", "Bearer "+info.ApiKey)
	header.Set("Content-Type", "application/json")
	header.Set("Accept", "application/json")
	return nil
}

type submitPayload struct {
	Model string         `json:"model"`
	Input map[string]any `json:"input"`
}

func (a *Adaptor) ConvertImageRequest(_ *gin.Context, info *relaycommon.RelayInfo, request dto.ImageRequest) (any, error) {
	if info.RelayMode != relayconstant.RelayModeImagesGenerations &&
		info.RelayMode != relayconstant.RelayModeImagesEdits {
		return nil, errors.New("imagineart: this channel serves image generation and edits only; use the task protocol for video")
	}
	modelName := strings.TrimSpace(info.UpstreamModelName)
	if modelName == "" {
		modelName = strings.TrimSpace(request.Model)
	}
	if modelName == "" {
		return nil, errors.New("imagineart: model is required")
	}
	prompt := strings.TrimSpace(request.Prompt)
	if prompt == "" {
		return nil, errors.New("imagineart: prompt is required")
	}
	if len([]rune(prompt)) > 2000 {
		return nil, errors.New("imagineart: prompt must be at most 2000 characters")
	}
	if request.N != nil && *request.N != 1 {
		return nil, errors.New("imagineart: n must be 1, one generation job per request")
	}
	if request.Mask != nil {
		return nil, errors.New("imagineart: mask is not supported")
	}
	if format := strings.ToLower(strings.TrimSpace(request.ResponseFormat)); format != "" && format != "url" {
		return nil, errors.New("imagineart: response_format must be url, results are signed URLs")
	}
	if quality := strings.TrimSpace(request.Quality); quality != "" {
		return nil, errors.New("imagineart: quality is not supported")
	}
	if request.Watermark != nil {
		return nil, errors.New("imagineart: watermark is not supported")
	}

	spec, known := imageSpecs[modelName]
	refs, err := imageReferences(request)
	if err != nil {
		return nil, err
	}
	if info.RelayMode == relayconstant.RelayModeImagesEdits && len(refs) == 0 {
		return nil, errors.New("imagineart: image edits require at least one reference image")
	}
	if known {
		if spec.needRefs && len(refs) == 0 {
			return nil, fmt.Errorf("imagineart %s: image_urls is required, send at least one reference image", modelName)
		}
		if !spec.needRefs && len(refs) > 0 {
			return nil, fmt.Errorf("imagineart %s: reference images are not supported by this model", modelName)
		}
		if spec.maxRefs > 0 && len(refs) > spec.maxRefs {
			return nil, fmt.Errorf("imagineart %s: at most %d reference images", modelName, spec.maxRefs)
		}
	}
	for i, ref := range refs {
		if err := validateHTTPSURL(fmt.Sprintf("image_urls[%d]", i), ref); err != nil {
			return nil, err
		}
	}

	ratio, resolution, err := resolveRatioAndResolution(request, spec, known)
	if err != nil {
		return nil, err
	}
	style := rawString(request.Style)
	if style == "" {
		style = extraString(request, "style")
	}
	if style != "" {
		if known && !spec.style {
			return nil, fmt.Errorf("imagineart %s: style is only supported by imagineart-1.5 and imagineart-1.5-pro", modelName)
		}
		if known {
			if _, ok := imageStyles[style]; !ok {
				return nil, fmt.Errorf("imagineart %s: unsupported style %q", modelName, style)
			}
		}
	}

	input := map[string]any{"prompt": prompt}
	if ratio != "" {
		input["aspect_ratio"] = ratio
	}
	if resolution != "" {
		input["resolution"] = resolution
	}
	if style != "" {
		input["style"] = style
	}
	if len(refs) > 0 {
		input["image_urls"] = refs
	}
	return submitPayload{Model: modelName, Input: input}, nil
}

// resolveRatioAndResolution maps the OpenAI size field (ratio string, pixel
// size, or 1K/2K tier) plus aspect_ratio/resolution extras onto ImagineArt
// inputs. A size tier is only forwarded as resolution to models outside the
// curated set, whose catalog entry may declare one; the curated models take
// aspect_ratio alone, so the tier has nothing to map to there.
func resolveRatioAndResolution(request dto.ImageRequest, spec imageSpec, known bool) (string, string, error) {
	ratio := extraString(request, "aspect_ratio", "aspectRatio", "ratio")
	resolution := extraString(request, "resolution", "image_size", "imageSize")
	size := strings.TrimSpace(request.Size)
	switch {
	case size == "" || strings.EqualFold(size, "auto"):
	case strings.Contains(size, ":"):
		if ratio == "" {
			ratio = size
		}
	case isSizeTier(size):
		if resolution == "" {
			resolution = strings.ToUpper(size)
		}
	default:
		pixelRatio, err := nearestRatio(size, spec, known)
		if err != nil {
			return "", "", err
		}
		if ratio == "" {
			ratio = pixelRatio
		}
	}
	if ratio != "" && known {
		if !spec.supportsRatio(ratio) {
			return "", "", fmt.Errorf("imagineart: unsupported aspect_ratio %q for this model", ratio)
		}
	}
	if known {
		// Curated models declare no resolution input; sending one is a 400.
		resolution = ""
	}
	return ratio, resolution, nil
}

func isSizeTier(size string) bool {
	switch strings.ToUpper(strings.TrimSpace(size)) {
	case "1K", "2K", "3K", "4K":
		return true
	default:
		return false
	}
}

func nearestRatio(size string, spec imageSpec, known bool) (string, error) {
	width, height, ok := strings.Cut(strings.ToLower(size), "x")
	w, errW := strconv.ParseFloat(strings.TrimSpace(width), 64)
	h, errH := strconv.ParseFloat(strings.TrimSpace(height), 64)
	if !ok || errW != nil || errH != nil || w <= 0 || h <= 0 {
		return "", fmt.Errorf("imagineart: size must be an aspect ratio, a size tier, or WIDTHxHEIGHT, got %q", size)
	}
	candidates := []string{"1:1", "9:16", "16:9", "4:3", "3:4", "2:3", "3:2", "21:9", "4:5", "5:4"}
	if known {
		candidates = candidates[:0]
		for _, ratio := range spec.ratios {
			if ratio != "auto" {
				candidates = append(candidates, ratio)
			}
		}
	}
	target := math.Log(w / h)
	best, bestDiff := "", math.Inf(1)
	for _, candidate := range candidates {
		left, right, _ := strings.Cut(candidate, ":")
		cw, _ := strconv.ParseFloat(left, 64)
		ch, _ := strconv.ParseFloat(right, 64)
		if diff := math.Abs(math.Log(cw/ch) - target); diff < bestDiff {
			best, bestDiff = candidate, diff
		}
	}
	return best, nil
}

func imageReferences(request dto.ImageRequest) ([]string, error) {
	values := make([]string, 0, len(request.Images))
	appendValue := func(value string) {
		value = strings.TrimSpace(value)
		if value == "" {
			return
		}
		for _, existing := range values {
			if existing == value {
				return
			}
		}
		values = append(values, value)
	}
	appendRaw := func(raw json.RawMessage, field string) error {
		if len(raw) == 0 || string(raw) == "null" {
			return nil
		}
		var single string
		if common.Unmarshal(raw, &single) == nil {
			appendValue(single)
			return nil
		}
		var many []string
		if common.Unmarshal(raw, &many) == nil {
			for _, value := range many {
				appendValue(value)
			}
			return nil
		}
		var references []dto.ImageURLReference
		if err := common.Unmarshal(raw, &references); err != nil {
			return fmt.Errorf("imagineart: %s must be a URL, URL array, or image_url object array", field)
		}
		for _, reference := range references {
			if strings.TrimSpace(reference.ImageURL) == "" {
				return fmt.Errorf("imagineart: %s image_url must not be empty", field)
			}
			appendValue(reference.ImageURL)
		}
		return nil
	}
	if err := appendRaw(request.Image, "image"); err != nil {
		return nil, err
	}
	for _, reference := range request.Images {
		if strings.TrimSpace(reference.ImageURL) == "" {
			return nil, errors.New("imagineart: images image_url must not be empty")
		}
		appendValue(reference.ImageURL)
	}
	for _, key := range []string{"image_urls", "urls"} {
		if err := appendRaw(request.Extra[key], key); err != nil {
			return nil, err
		}
	}
	return values, nil
}

func validateHTTPSURL(field, value string) error {
	parsed, err := url.Parse(value)
	if err != nil || !strings.EqualFold(parsed.Scheme, "https") || strings.TrimSpace(parsed.Host) == "" || len(value) > 2048 {
		return fmt.Errorf("imagineart: %s must be a public https URL of at most 2048 characters", field)
	}
	return nil
}

func rawString(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var value string
	if common.Unmarshal(raw, &value) != nil {
		return ""
	}
	return strings.TrimSpace(value)
}

func extraString(request dto.ImageRequest, keys ...string) string {
	for _, key := range keys {
		if value := rawString(request.Extra[key]); value != "" {
			return value
		}
	}
	return ""
}

// generation is the ImagineArt envelope: {status, message, data:{...}}.
type generation struct {
	Status  string `json:"status"`
	Message string `json:"message"`
	Data    *struct {
		ID      string `json:"id"`
		Status  string `json:"status"`
		Message string `json:"message"`
		Error   string `json:"error"`
		Images  []struct {
			URL string `json:"url"`
		} `json:"images"`
	} `json:"data"`
}

func (g *generation) state() string {
	if g == nil || g.Data == nil {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(g.Data.Status))
}

func (g *generation) failureMessage() string {
	if g == nil {
		return ""
	}
	if g.Data != nil {
		if message := strings.TrimSpace(g.Data.Message); message != "" {
			return message
		}
		if message := strings.TrimSpace(g.Data.Error); message != "" {
			return message
		}
	}
	return strings.TrimSpace(g.Message)
}

// DoRequest submits the generation and polls until it completes or fails,
// returning a synthesized response carrying the final envelope for DoResponse.
func (a *Adaptor) DoRequest(c *gin.Context, info *relaycommon.RelayInfo, requestBody io.Reader) (any, error) {
	submitURL, err := a.GetRequestURL(info)
	if err != nil {
		return nil, err
	}
	httpReq, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, submitURL, requestBody)
	if err != nil {
		return nil, fmt.Errorf("imagineart: new submit request failed: %w", err)
	}
	if err := a.SetupRequestHeader(c, &httpReq.Header, info); err != nil {
		return nil, err
	}
	resp, err := channel.DoRequest(c, httpReq, info)
	if err != nil {
		if c.Request.Context().Err() != nil {
			return nil, err
		}
		// The submit may have been accepted before the connection was
		// lost; 504 is the status the relay never retries, so the paid
		// generation is not submitted a second time on another channel.
		return synthesizeGatewayTimeout(fmt.Sprintf(
			"imagineart: the generation may have been accepted, check your ImagineArt API history before submitting again: %v", err)), nil
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return synthesizeGatewayTimeout(fmt.Sprintf(
			"imagineart: the generation may have been accepted, check your ImagineArt API history before submitting again: read submit body failed: %v", err)), nil
	}
	var submitted generation
	if err := common.Unmarshal(body, &submitted); err != nil || submitted.Data == nil || strings.TrimSpace(submitted.Data.ID) == "" {
		if resp.StatusCode >= 500 && resp.StatusCode != http.StatusServiceUnavailable {
			// A 5xx other than 503 does not say whether the generation
			// was accepted; do not let the relay submit it again. 503
			// means not accepted, so it stays retryable below.
			return synthesizeGatewayTimeout(fmt.Sprintf(
				"imagineart: submit returned HTTP %d and the generation may have been accepted, check your ImagineArt API history before submitting again: %s",
				resp.StatusCode, strings.TrimSpace(string(body)))), nil
		}
		// Not a generation acknowledgement: hand the upstream reply to
		// DoResponse untouched so its error surfaces as-is.
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return synthesizeJSONResponse(resp.StatusCode, body), nil
		}
		return synthesizeGatewayTimeout(fmt.Sprintf(
			"imagineart: submit returned no generation id and the generation may have been accepted, check your ImagineArt API history before submitting again, body=%s", string(body))), nil
	}
	switch submitted.state() {
	case "completed", "failed":
		return synthesizeJSONResponse(http.StatusOK, body), nil
	}
	finalBody, err := a.pollUntilTerminal(c.Request.Context(), info, strings.TrimSpace(submitted.Data.ID))
	if err != nil {
		if c.Request.Context().Err() != nil {
			return nil, err
		}
		// The generation exists and may still complete; a raw error
		// would surface as a retryable 500 and risk a second paid
		// submission, so report 504, which the relay never retries.
		return synthesizeGatewayTimeout(err.Error()), nil
	}
	return synthesizeJSONResponse(http.StatusOK, finalBody), nil
}

func (a *Adaptor) pollUntilTerminal(ctx context.Context, info *relaycommon.RelayInfo, generationID string) ([]byte, error) {
	client, err := service.GetHttpClientWithProxy(info.ChannelSetting.Proxy)
	if err != nil {
		return nil, fmt.Errorf("imagineart: build poll client failed: %w", err)
	}
	if client == nil {
		client = http.DefaultClient
	}
	timeout := pollTimeout
	if common.RelayTimeout > 0 {
		timeout = time.Duration(common.RelayTimeout) * time.Second
	}
	deadline := time.Now().Add(timeout)
	statusURL := NormalizeRoot(info.ChannelBaseUrl) + fmt.Sprintf(statusPath, url.PathEscape(generationID))
	for {
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(pollInterval):
		}
		if time.Now().After(deadline) {
			return nil, fmt.Errorf("imagineart: generation %s was still running after %s, check it in your ImagineArt API history", generationID, timeout)
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, statusURL, nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+info.ApiKey)
		req.Header.Set("Accept", "application/json")
		resp, err := client.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			// A transient transport error says nothing about the
			// generation; keep polling until the deadline.
			continue
		}
		body, readErr := io.ReadAll(resp.Body)
		resp.Body.Close()
		if readErr != nil {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			continue
		}
		if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500 {
			// A transient poll failure says nothing about the generation;
			// keep polling until the deadline instead of failing the node.
			continue
		}
		if resp.StatusCode != http.StatusOK {
			return synthesizeErrorBody(body, resp.StatusCode), nil
		}
		var polled generation
		if err := common.Unmarshal(body, &polled); err != nil {
			return nil, fmt.Errorf("imagineart: unmarshal poll body failed: %w, body=%s", err, string(body))
		}
		switch polled.state() {
		case "completed", "failed":
			return body, nil
		case "pending", "queued", "processing", "running", "in_progress", "":
			continue
		default:
			return nil, fmt.Errorf("imagineart: generation %s returned unknown status %q", generationID, polled.state())
		}
	}
}

// synthesizeErrorBody wraps a non-200 poll reply so DoResponse reports the
// upstream message instead of treating it as a generation state.
func synthesizeErrorBody(body []byte, statusCode int) []byte {
	var envelope generation
	if common.Unmarshal(body, &envelope) == nil && envelope.failureMessage() != "" {
		return body
	}
	wrapped, err := common.Marshal(map[string]any{
		"status":  "error",
		"message": fmt.Sprintf("imagineart: poll returned HTTP %d: %s", statusCode, strings.TrimSpace(string(body))),
	})
	if err != nil {
		return body
	}
	return wrapped
}

func (a *Adaptor) DoResponse(c *gin.Context, resp *http.Response, info *relaycommon.RelayInfo) (usage any, err *types.NewAPIError) {
	defer resp.Body.Close()
	body, readErr := io.ReadAll(resp.Body)
	if readErr != nil {
		return nil, types.NewError(fmt.Errorf("imagineart: read upstream body failed: %w", readErr), types.ErrorCodeReadResponseBodyFailed)
	}
	var result generation
	if unmarshalErr := common.Unmarshal(body, &result); unmarshalErr != nil {
		return nil, types.NewErrorWithStatusCode(
			fmt.Errorf("imagineart: unmarshal upstream body failed: %w, body=%s", unmarshalErr, string(body)),
			types.ErrorCodeBadResponseBody, http.StatusBadGateway)
	}
	if result.state() != "completed" {
		message := result.failureMessage()
		if message == "" {
			message = fmt.Sprintf("imagineart: generation did not complete (status %q)", result.state())
		}
		statusCode := resp.StatusCode
		if statusCode < 400 {
			statusCode = http.StatusBadGateway
		}
		return nil, types.NewErrorWithStatusCode(errors.New(message), types.ErrorCodeBadResponse, statusCode)
	}
	payload := dto.ImageResponse{Created: time.Now().Unix()}
	for _, image := range result.Data.Images {
		if imageURL := strings.TrimSpace(image.URL); imageURL != "" {
			payload.Data = append(payload.Data, dto.ImageData{Url: imageURL})
		}
	}
	if len(payload.Data) == 0 {
		return nil, types.NewErrorWithStatusCode(
			errors.New("imagineart: generation completed without any image URL"),
			types.ErrorCodeBadResponse, http.StatusBadGateway)
	}
	data, marshalErr := common.Marshal(payload)
	if marshalErr != nil {
		return nil, types.NewError(fmt.Errorf("imagineart: marshal image response failed: %w", marshalErr), types.ErrorCodeBadResponseBody)
	}
	c.Writer.Header().Set("Content-Type", "application/json")
	c.Writer.WriteHeader(http.StatusOK)
	if _, writeErr := c.Writer.Write(data); writeErr != nil {
		logger.LogError(c, fmt.Sprintf("imagineart: write response failed: %v", writeErr))
	}
	return &dto.Usage{PromptTokens: 1, TotalTokens: 1}, nil
}

func (a *Adaptor) GetModelList() []string { return ModelList }

func (a *Adaptor) GetChannelName() string { return ChannelName }

// synthesizeGatewayTimeout wraps a message in the generation envelope at
// HTTP 504, the status the relay never retries, for outcomes where the paid
// generation may already exist.
func synthesizeGatewayTimeout(message string) *http.Response {
	body, err := common.Marshal(map[string]any{"status": "error", "message": message})
	if err != nil {
		body = []byte(message)
	}
	return synthesizeJSONResponse(http.StatusGatewayTimeout, body)
}

func synthesizeJSONResponse(status int, body []byte) *http.Response {
	header := http.Header{}
	header.Set("Content-Type", "application/json")
	return &http.Response{
		StatusCode:    status,
		Status:        fmt.Sprintf("%d %s", status, http.StatusText(status)),
		Header:        header,
		Body:          io.NopCloser(bytes.NewReader(body)),
		ContentLength: int64(len(body)),
	}
}
