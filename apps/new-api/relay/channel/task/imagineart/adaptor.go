// Package imagineart relays ImagineArt (https://api.imagine.art) async
// video generation as a task: submit to /v1/video/generate, then poll
// /v1/generations/{id}/status. Image generation lives in
// relay/channel/imagineart.
package imagineart

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay/channel"
	imagineartimage "github.com/QuantumNous/new-api/relay/channel/imagineart"
	taskcommon "github.com/QuantumNous/new-api/relay/channel/task/taskcommon"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relay/helper"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const (
	ChannelName = imagineartimage.ChannelName

	submitPath = "/v1/video/generate"
	statusPath = "/v1/generations/%s/status"

	modelHappyWan           = "happy-wan"
	modelHappyWanFrames     = "happy-wan-frames"
	modelHappyWanReferences = "happy-wan-references"
	modelFrame              = "imagineart-frame-1.0"
)

// ModelList is the curated set of video models from the public catalog
// (GET /v1/models, checked 2026-12-29). Any other catalog model ID
// configured on the channel is forwarded with the inputs the client
// supplied; ImagineArt validates it.
var ModelList = []string{
	modelHappyWan,
	modelHappyWanFrames,
	modelHappyWanReferences,
	modelFrame,
}

// happyWanRatios is ordered so pixelSpec tie-breaks are deterministic:
// on an exact tie the earlier ratio wins.
var happyWanRatios = []string{"16:9", "4:3", "1:1", "3:4", "9:16", "21:9", "adaptive"}

func isHappyWanRatio(ratio string) bool {
	for _, candidate := range happyWanRatios {
		if candidate == ratio {
			return true
		}
	}
	return false
}

type TaskAdaptor struct {
	taskcommon.BaseBilling
	apiKey  string
	baseURL string
}

func (a *TaskAdaptor) Init(info *relaycommon.RelayInfo) {
	a.baseURL = imagineartimage.NormalizeRoot(info.ChannelBaseUrl)
	a.apiKey = info.ApiKey
}

func (a *TaskAdaptor) ValidateRequestAndSetAction(c *gin.Context, info *relaycommon.RelayInfo) *dto.TaskError {
	if taskErr := relaycommon.ValidateBasicTaskRequest(c, info, constant.TaskActionGenerate); taskErr != nil {
		return taskErr
	}
	// RelayTaskSubmit applies the channel model_mapping after validation,
	// so validate against the mapped upstream model, not the name the
	// client sent, or a mapped channel is checked against the wrong spec.
	req, err := relaycommon.GetTaskRequest(c)
	if err != nil {
		return service.TaskErrorWrapperLocal(err, "invalid_request", http.StatusBadRequest)
	}
	originModel := strings.TrimSpace(info.OriginModelName)
	if originModel == "" {
		originModel = strings.TrimSpace(req.Model)
	}
	mappedModel, _, err := helper.MapModelName(c.GetString("model_mapping"), originModel)
	if err != nil {
		return service.TaskErrorWrapperLocal(err, "model_mapping_failed", http.StatusBadRequest)
	}
	if _, err := buildSubmitPayload(mappedModel, req); err != nil {
		return service.TaskErrorWrapperLocal(err, "invalid_request", http.StatusBadRequest)
	}
	return nil
}

func (a *TaskAdaptor) BuildRequestURL(_ *relaycommon.RelayInfo) (string, error) {
	return a.baseURL + submitPath, nil
}

func (a *TaskAdaptor) BuildRequestHeader(_ *gin.Context, req *http.Request, _ *relaycommon.RelayInfo) error {
	req.Header.Set("Authorization", "Bearer "+a.apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	return nil
}

func (a *TaskAdaptor) BuildRequestBody(c *gin.Context, info *relaycommon.RelayInfo) (io.Reader, error) {
	payload, err := a.buildPayload(c, info)
	if err != nil {
		return nil, err
	}
	data, err := common.Marshal(payload)
	if err != nil {
		return nil, err
	}
	return bytes.NewReader(data), nil
}

// DoRequest reports every outcome in which the paid generation may already
// exist (a lost connection, a timeout, a 5xx other than 503) as 504, the
// status the relay never retries, so a task is not submitted twice.
func (a *TaskAdaptor) DoRequest(c *gin.Context, info *relaycommon.RelayInfo, requestBody io.Reader) (*http.Response, error) {
	resp, err := channel.DoTaskApiRequest(a, c, info, requestBody)
	if err != nil {
		message := "imagineart: the generation may have been accepted, check your ImagineArt API history before submitting again: " + err.Error()
		return &http.Response{
			StatusCode: http.StatusGatewayTimeout,
			Header:     make(http.Header),
			Body:       io.NopCloser(strings.NewReader(message)),
		}, nil
	}
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		// ImagineArt answers 202 Accepted; RelayTaskSubmit only accepts
		// 200, and failing there would discard an already billed job.
		resp.StatusCode = http.StatusOK
	}
	if resp.StatusCode >= http.StatusInternalServerError && resp.StatusCode != http.StatusServiceUnavailable {
		resp.StatusCode = http.StatusGatewayTimeout
	}
	return resp, nil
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
		Videos  []struct {
			URL string `json:"url"`
		} `json:"videos"`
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

func (g *generation) resultURL() string {
	if g == nil || g.Data == nil {
		return ""
	}
	for _, video := range g.Data.Videos {
		if videoURL := strings.TrimSpace(video.URL); videoURL != "" {
			return videoURL
		}
	}
	return ""
}

func (a *TaskAdaptor) DoResponse(c *gin.Context, resp *http.Response, info *relaycommon.RelayInfo) (string, []byte, *dto.TaskError) {
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", nil, service.TaskErrorWrapper(err, "read_response_body_failed", http.StatusGatewayTimeout)
	}
	_ = resp.Body.Close()
	var submitted generation
	if err := common.Unmarshal(body, &submitted); err != nil {
		// The submit may have been accepted; 504 keeps the relay from
		// submitting the paid generation a second time.
		return "", nil, service.TaskErrorWrapper(
			fmt.Errorf("imagineart: unmarshal submit body failed: %w, body=%s", err, string(body)),
			"unmarshal_response_body_failed", http.StatusGatewayTimeout)
	}
	if submitted.Data == nil || strings.TrimSpace(submitted.Data.ID) == "" {
		message := submitted.failureMessage()
		if message == "" {
			message = "imagineart: video submission returned no generation id"
		}
		statusCode := resp.StatusCode
		if statusCode < 400 {
			statusCode = http.StatusBadGateway
		}
		return "", body, service.TaskErrorWrapper(errors.New(message), "imagineart_submit_failed", statusCode)
	}
	result := dto.NewOpenAIVideo()
	result.ID = info.PublicTaskID
	result.TaskID = info.PublicTaskID
	result.Model = info.OriginModelName
	result.CreatedAt = time.Now().Unix()
	switch submitted.state() {
	case "completed":
		result.Status = dto.VideoStatusCompleted
		result.Progress = 100
		if videoURL := submitted.resultURL(); videoURL != "" {
			result.SetMetadata("url", videoURL)
		}
	case "failed":
		result.Status = dto.VideoStatusFailed
		result.Progress = 100
		result.Error = &dto.OpenAIVideoError{Message: submitted.failureMessage()}
	default:
		result.Status = dto.VideoStatusQueued
		result.SetProgressStr(taskcommon.ProgressQueued)
	}
	c.JSON(http.StatusOK, result)
	return strings.TrimSpace(submitted.Data.ID), body, nil
}

func (a *TaskAdaptor) FetchTask(baseURL, key string, body map[string]any, proxy string) (*http.Response, error) {
	generationID, _ := body["task_id"].(string)
	if strings.TrimSpace(generationID) == "" {
		return nil, errors.New("imagineart: task_id is required")
	}
	requestURL := imagineartimage.NormalizeRoot(baseURL) + fmt.Sprintf(statusPath, url.PathEscape(strings.TrimSpace(generationID)))
	req, err := http.NewRequest(http.MethodGet, requestURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Accept", "application/json")
	client, err := service.GetHttpClientWithProxy(proxy)
	if err != nil {
		return nil, fmt.Errorf("imagineart: new proxy http client failed: %w", err)
	}
	if client == nil {
		client = http.DefaultClient
	}
	return client.Do(req)
}

func (a *TaskAdaptor) ParseTaskResult(body []byte) (*relaycommon.TaskInfo, error) {
	var polled generation
	if err := common.Unmarshal(body, &polled); err != nil {
		return nil, fmt.Errorf("imagineart: unmarshal task result failed: %w", err)
	}
	switch polled.state() {
	case "pending", "queued":
		return &relaycommon.TaskInfo{Status: model.TaskStatusQueued, Progress: taskcommon.ProgressQueued}, nil
	case "processing", "running", "in_progress":
		return &relaycommon.TaskInfo{Status: model.TaskStatusInProgress, Progress: taskcommon.ProgressInProgress}, nil
	case "completed":
		videoURL := polled.resultURL()
		if videoURL == "" {
			return nil, errors.New("imagineart: generation completed without any video URL")
		}
		return &relaycommon.TaskInfo{Status: model.TaskStatusSuccess, Progress: taskcommon.ProgressComplete, Url: videoURL}, nil
	case "failed":
		reason := polled.failureMessage()
		if reason == "" {
			reason = "imagineart: generation failed"
		}
		return &relaycommon.TaskInfo{Status: model.TaskStatusFailure, Progress: taskcommon.ProgressComplete, Reason: reason}, nil
	default:
		// An empty or unrecognized status is not a terminal state, even
		// when the envelope carries a message: returning an error keeps
		// the poller polling instead of failing a live generation.
		if message := polled.failureMessage(); message != "" {
			return nil, fmt.Errorf("imagineart: generation returned unknown status %q: %s", polled.state(), message)
		}
		return nil, fmt.Errorf("imagineart: generation returned unknown status %q", polled.state())
	}
}

func (a *TaskAdaptor) ConvertToOpenAIVideo(task *model.Task) ([]byte, error) {
	result := dto.NewOpenAIVideo()
	result.ID = task.TaskID
	result.TaskID = task.TaskID
	result.Model = task.Properties.OriginModelName
	result.Status = task.Status.ToVideoStatus()
	result.SetProgressStr(task.Progress)
	result.CreatedAt = task.CreatedAt
	result.CompletedAt = task.UpdatedAt
	if videoURL := strings.TrimSpace(task.GetResultURL()); videoURL != "" {
		result.SetMetadata("url", videoURL)
	}
	if len(task.Data) > 0 {
		var stored generation
		if common.Unmarshal(task.Data, &stored) == nil {
			if videoURL := stored.resultURL(); videoURL != "" {
				result.SetMetadata("url", videoURL)
			}
			if message := stored.failureMessage(); message != "" && task.Status == model.TaskStatusFailure {
				result.Error = &dto.OpenAIVideoError{Message: message}
			}
		}
	}
	if result.Error == nil && task.Status == model.TaskStatusFailure && strings.TrimSpace(task.FailReason) != "" {
		result.Error = &dto.OpenAIVideoError{Message: task.FailReason}
	}
	return common.Marshal(result)
}

func (a *TaskAdaptor) GetModelList() []string { return ModelList }

func (a *TaskAdaptor) GetChannelName() string { return ChannelName }

type submitPayload struct {
	Model string         `json:"model"`
	Input map[string]any `json:"input"`
}

func (a *TaskAdaptor) buildPayload(c *gin.Context, info *relaycommon.RelayInfo) (submitPayload, error) {
	req, err := relaycommon.GetTaskRequest(c)
	if err != nil {
		return submitPayload{}, err
	}
	modelName := strings.TrimSpace(info.UpstreamModelName)
	if modelName == "" {
		modelName = strings.TrimSpace(req.Model)
	}
	return buildSubmitPayload(modelName, req)
}

// media is one reference or frame gathered from the request, with the role
// the client gave it. Roles keep first/last frames distinct from references.
type media struct {
	kind string // image, video, or audio
	role string // first_frame, last_frame, reference_image, reference_video, reference_audio
	url  string
}

func buildSubmitPayload(modelName string, req relaycommon.TaskSubmitReq) (submitPayload, error) {
	if modelName == "" {
		return submitPayload{}, errors.New("imagineart: model is required")
	}
	if req.N != nil && *req.N != 1 {
		return submitPayload{}, errors.New("imagineart: n must be 1, one generation job per request")
	}
	if req.Seed != nil {
		return submitPayload{}, fmt.Errorf("imagineart %s: seed is not supported", modelName)
	}
	prompt := strings.TrimSpace(req.Prompt)
	mediaItems, err := collectMedia(modelName, req)
	if err != nil {
		return submitPayload{}, err
	}
	for _, item := range mediaItems {
		if err := validateHTTPSURL(item.role, item.url); err != nil {
			return submitPayload{}, err
		}
	}
	resolution, duration := taskcommon.ResolveTaskVideoSpec(&req)
	ratio := strings.TrimSpace(req.AspectRatio)
	if ratio == "" {
		if value, ok := req.Metadata["aspect_ratio"].(string); ok {
			ratio = strings.TrimSpace(value)
		}
	}
	if size := strings.TrimSpace(req.Size); size != "" {
		switch {
		case strings.Contains(size, ":"):
			if ratio == "" {
				ratio = size
			}
		case isResolutionTier(size):
			if resolution == "" {
				resolution = size
			}
		default:
			pixelRatio, pixelResolution, err := pixelSpec(size)
			if err != nil {
				return submitPayload{}, err
			}
			if ratio == "" {
				ratio = pixelRatio
			}
			if resolution == "" {
				resolution = pixelResolution
			}
		}
	}
	generateAudio := metadataBool(req.Metadata, "generate_audio", "generateAudio", "with_audio")

	input := map[string]any{}
	switch modelName {
	case modelHappyWan, modelHappyWanFrames, modelHappyWanReferences:
		if err := applyHappyWanSpec(input, modelName, prompt, resolution, duration, ratio, generateAudio); err != nil {
			return submitPayload{}, err
		}
		if err := applyHappyWanMedia(input, modelName, mediaItems); err != nil {
			return submitPayload{}, err
		}
	case modelFrame:
		if err := applyFrameSpec(input, prompt, resolution, duration, ratio, generateAudio, mediaItems); err != nil {
			return submitPayload{}, err
		}
	default:
		// A catalog model outside the curated set: forward only the inputs
		// the client supplied and let ImagineArt validate them.
		if prompt != "" {
			input["prompt"] = prompt
		}
		if resolution != "" {
			input["resolution"] = resolution
		}
		if duration > 0 {
			input["duration"] = duration
		}
		if ratio != "" {
			input["aspect_ratio"] = ratio
		}
		if generateAudio != nil {
			input["generate_audio"] = *generateAudio
		}
		for _, item := range mediaItems {
			switch item.role {
			case "first_frame":
				input["image_url"] = item.url
			case "last_frame":
				input["end_image_url"] = item.url
			case "reference_image":
				input["reference_image_urls"] = appendStrings(input["reference_image_urls"], item.url)
			case "reference_video":
				input["reference_video_urls"] = appendStrings(input["reference_video_urls"], item.url)
			case "reference_audio":
				input["reference_audio_urls"] = appendStrings(input["reference_audio_urls"], item.url)
			}
		}
	}
	return submitPayload{Model: modelName, Input: input}, nil
}

func applyHappyWanSpec(input map[string]any, modelName, prompt, resolution string, duration int, ratio string, generateAudio *bool) error {
	if modelName != modelHappyWanReferences && prompt == "" {
		return fmt.Errorf("imagineart %s: prompt is required", modelName)
	}
	if len([]rune(prompt)) > 2000 {
		return fmt.Errorf("imagineart %s: prompt must be at most 2000 characters", modelName)
	}
	if prompt != "" {
		input["prompt"] = prompt
	}
	if resolution != "" {
		normalized := strings.ToUpper(strings.TrimSpace(resolution))
		if normalized != "480P" && normalized != "720P" && normalized != "1080P" {
			return fmt.Errorf("imagineart %s: resolution must be 480P, 720P, or 1080P, got %q", modelName, resolution)
		}
		input["resolution"] = normalized
	}
	if duration != 0 {
		if duration < 2 || duration > 45 {
			return fmt.Errorf("imagineart %s: duration must be between 2 and 45 seconds", modelName)
		}
		input["duration"] = duration
	}
	if ratio != "" {
		if !isHappyWanRatio(ratio) {
			return fmt.Errorf("imagineart %s: unsupported aspect_ratio %q", modelName, ratio)
		}
		input["aspect_ratio"] = ratio
	}
	if generateAudio != nil {
		input["generate_audio"] = *generateAudio
	}
	return nil
}

func applyHappyWanMedia(input map[string]any, modelName string, items []media) error {
	var firstFrame, lastFrame string
	var refImages, refVideos, refAudios []string
	for _, item := range items {
		switch item.role {
		case "first_frame":
			firstFrame = item.url
		case "last_frame":
			lastFrame = item.url
		case "reference_image":
			refImages = append(refImages, item.url)
		case "reference_video":
			refVideos = append(refVideos, item.url)
		case "reference_audio":
			refAudios = append(refAudios, item.url)
		}
	}
	switch modelName {
	case modelHappyWan:
		if len(items) > 0 {
			return fmt.Errorf("imagineart %s: text-to-video takes no reference media, use %s for frames or %s for references",
				modelName, modelHappyWanFrames, modelHappyWanReferences)
		}
	case modelHappyWanFrames:
		if firstFrame == "" && len(refImages) == 1 && lastFrame == "" {
			// A single unroled image on the frames model is the first frame.
			firstFrame, refImages = refImages[0], nil
		}
		if firstFrame == "" {
			return fmt.Errorf("imagineart %s: image_url is required, send a first frame", modelName)
		}
		if len(refImages)+len(refVideos)+len(refAudios) > 0 {
			return fmt.Errorf("imagineart %s: takes a first and an optional last frame only, not references", modelName)
		}
		input["image_url"] = firstFrame
		if lastFrame != "" {
			input["end_image_url"] = lastFrame
		}
	case modelHappyWanReferences:
		if firstFrame != "" || lastFrame != "" {
			return fmt.Errorf("imagineart %s: frames belong to %s, send references as images, videos, or audios",
				modelName, modelHappyWanFrames)
		}
		if len(refImages)+len(refVideos)+len(refAudios) == 0 {
			return fmt.Errorf("imagineart %s: at least one reference image, video, or audio is required", modelName)
		}
		for field, values := range map[string][]string{
			"reference_image_urls": refImages,
			"reference_video_urls": refVideos,
			"reference_audio_urls": refAudios,
		} {
			if len(values) > 10 {
				return fmt.Errorf("imagineart %s: %s takes at most 10 URLs", modelName, field)
			}
			if len(values) > 0 {
				input[field] = values
			}
		}
	}
	return nil
}

func applyFrameSpec(input map[string]any, prompt, resolution string, duration int, ratio string, generateAudio *bool, items []media) error {
	if len([]rune(prompt)) > 500 {
		return fmt.Errorf("imagineart %s: prompt must be at most 500 characters", modelFrame)
	}
	if duration != 0 {
		return fmt.Errorf("imagineart %s: duration is not supported, the clip follows the audio", modelFrame)
	}
	if ratio != "" {
		return fmt.Errorf("imagineart %s: aspect_ratio is not supported", modelFrame)
	}
	if generateAudio != nil {
		return fmt.Errorf("imagineart %s: generate_audio is not supported, audio_url is required instead", modelFrame)
	}
	normalized := strings.ToLower(strings.TrimSpace(resolution))
	if normalized == "" {
		return fmt.Errorf("imagineart %s: resolution is required, 480p or 720p", modelFrame)
	}
	if normalized != "480p" && normalized != "720p" {
		return fmt.Errorf("imagineart %s: resolution must be 480p or 720p, got %q", modelFrame, resolution)
	}
	var imageURL, audioURL string
	for _, item := range items {
		switch {
		case item.role == "first_frame" || (item.role == "reference_image" && imageURL == ""):
			if imageURL != "" {
				return fmt.Errorf("imagineart %s: takes one image_url only", modelFrame)
			}
			imageURL = item.url
		case item.kind == "audio" && audioURL == "":
			audioURL = item.url
		default:
			return fmt.Errorf("imagineart %s: takes one image_url and one audio_url only", modelFrame)
		}
	}
	if imageURL == "" {
		return fmt.Errorf("imagineart %s: image_url is required", modelFrame)
	}
	if audioURL == "" {
		return fmt.Errorf("imagineart %s: audio_url is required", modelFrame)
	}
	input["image_url"] = imageURL
	input["audio_url"] = audioURL
	input["resolution"] = normalized
	if prompt != "" {
		input["prompt"] = prompt
	}
	return nil
}

// collectMedia gathers frames and references from the request fields and
// from metadata.content, where the canvas puts media with their roles.
func collectMedia(modelName string, req relaycommon.TaskSubmitReq) ([]media, error) {
	var items []media
	add := func(kind, role, mediaURL string) {
		mediaURL = strings.TrimSpace(mediaURL)
		if mediaURL == "" {
			return
		}
		if role == "" {
			role = "reference_" + kind
		}
		for _, item := range items {
			if item.kind == kind && item.url == mediaURL && role == "reference_"+kind {
				return
			}
		}
		items = append(items, media{kind: kind, role: role, url: mediaURL})
	}
	add("image", "first_frame", req.StartFrame)
	add("image", "last_frame", req.EndFrame)
	content, _ := req.Metadata["content"].([]any)
	for _, entry := range content {
		item, _ := entry.(map[string]any)
		itemType, _ := item["type"].(string)
		if itemType == "text" {
			continue
		}
		kind, isMedia := strings.CutSuffix(itemType, "_url")
		target, _ := item[itemType].(map[string]any)
		mediaURL, _ := target["url"].(string)
		if !isMedia || mediaURL == "" || (kind != "image" && kind != "video" && kind != "audio") {
			return nil, fmt.Errorf("imagineart %s: unsupported metadata.content item of type %q", modelName, itemType)
		}
		role, _ := item["role"].(string)
		add(kind, role, mediaURL)
	}
	for _, mediaURL := range append([]string{req.Image, req.InputReference}, append(req.Images, req.ReferenceImages...)...) {
		add("image", "", mediaURL)
	}
	for _, mediaURL := range req.ReferenceVideos {
		add("video", "", mediaURL)
	}
	for _, video := range req.VideoReferences {
		add("video", "", video.URL)
	}
	if mediaURL, ok := req.Metadata["video_url"].(string); ok {
		add("video", "", mediaURL)
	}
	for _, mediaURL := range append(req.ReferenceAudios, req.Audios...) {
		add("audio", "", mediaURL)
	}
	if mediaURL, ok := req.Metadata["audio_url"].(string); ok {
		add("audio", "", mediaURL)
	}
	return items, nil
}

func validateHTTPSURL(field, value string) error {
	parsed, err := url.Parse(value)
	if err != nil || !strings.EqualFold(parsed.Scheme, "https") || strings.TrimSpace(parsed.Host) == "" || len(value) > 2048 {
		return fmt.Errorf("imagineart: %s must be a public https URL of at most 2048 characters", field)
	}
	return nil
}

func isResolutionTier(size string) bool {
	switch strings.ToLower(strings.TrimSpace(size)) {
	case "480p", "720p", "1080p":
		return true
	default:
		return false
	}
}

// pixelSpec maps a pixel size to the closest catalog aspect ratio and the
// resolution tier its shorter side falls in.
func pixelSpec(size string) (string, string, error) {
	width, height, ok := strings.Cut(strings.ToLower(size), "x")
	w, errW := strconv.Atoi(strings.TrimSpace(width))
	h, errH := strconv.Atoi(strings.TrimSpace(height))
	if !ok || errW != nil || errH != nil || w <= 0 || h <= 0 {
		return "", "", fmt.Errorf("imagineart: size must be an aspect ratio, a resolution tier, or WIDTHxHEIGHT, got %q", size)
	}
	ratio := "16:9"
	best := 1e9
	for _, candidate := range happyWanRatios {
		if candidate == "adaptive" {
			continue
		}
		left, right, _ := strings.Cut(candidate, ":")
		cw, _ := strconv.ParseFloat(left, 64)
		ch, _ := strconv.ParseFloat(right, 64)
		diff := cw/ch - float64(w)/float64(h)
		if diff < 0 {
			diff = -diff
		}
		if diff < best {
			best, ratio = diff, candidate
		}
	}
	shorter := w
	if h < shorter {
		shorter = h
	}
	resolution := "1080P"
	switch {
	case shorter <= 480:
		resolution = "480P"
	case shorter <= 720:
		resolution = "720P"
	}
	return ratio, resolution, nil
}

func metadataBool(metadata map[string]any, keys ...string) *bool {
	for _, key := range keys {
		if value, ok := metadata[key].(bool); ok {
			return &value
		}
	}
	return nil
}

func appendStrings(existing any, value string) []string {
	values, _ := existing.([]string)
	return append(values, value)
}
