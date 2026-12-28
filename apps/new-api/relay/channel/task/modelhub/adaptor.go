package modelhub

import (
	"bytes"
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
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay/channel"
	taskcommon "github.com/QuantumNous/new-api/relay/channel/task/taskcommon"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const (
	ChannelName           = "modelhub"
	defaultBaseURL        = "https://modelhub.cc"
	submitPath            = "/v1/videos/generations"
	pollPath              = "/v1/videos/tasks"
	userAgent             = "TapCanvas-NewAPI-ModelHub/1.0"
	defaultVideoDurationS = 5
	defaultVideoRatio     = "16:9"
)

// ModelList lists curated async video models exposed by GET https://modelhub.cc/v1/models.
// Any upstream model ID published in the live catalog is forwarded transparently
// without requiring code changes.
var ModelList = []string{
	"seedance-2.6-flash",
	"seedance-2.6",
	"seedance-2.5-flash",
	"seedance-2.5",
	"seedance-2.0-mini",
	"seedance-2.0-fast",
	"seedance-2.0",
	"kling-4.5-preview",
	"happywan",
	"happywan-prime",
}

var (
	validRatios = map[string]struct{}{
		"21:9": {},
		"16:9": {},
		"4:3":  {},
		"1:1":  {},
		"3:4":  {},
		"9:16": {},
	}
	validResolutions = map[string]struct{}{
		"480p":  {},
		"720p":  {},
		"1080p": {},
		"2k":    {},
		"2160p": {},
		"4k":    {},
	}
	firstLastFramesOnlyModels = map[string]struct{}{
		"kling-4.5-preview": {},
	}
)

type TaskAdaptor struct {
	taskcommon.BaseBilling
	apiKey  string
	baseURL string
}

type taskResponse struct {
	ID          string          `json:"id,omitempty"`
	TaskID      string          `json:"task_id,omitempty"`
	VideoID     string          `json:"video_id,omitempty"`
	Status      string          `json:"status,omitempty"`
	Model       string          `json:"model,omitempty"`
	Progress    json.RawMessage `json:"progress,omitempty"`
	URL         string          `json:"url,omitempty"`
	VideoURL    string          `json:"video_url,omitempty"`
	ContentURL  string          `json:"content_url,omitempty"`
	Duration    json.RawMessage `json:"duration,omitempty"`
	Seconds     json.RawMessage `json:"seconds,omitempty"`
	Size        string          `json:"size,omitempty"`
	Ratio       string          `json:"ratio,omitempty"`
	Resolution  string          `json:"resolution,omitempty"`
	Result      *nestedMedia    `json:"result,omitempty"`
	Content     *nestedMedia    `json:"content,omitempty"`
	Output      *nestedMedia    `json:"output,omitempty"`
	Data        *nestedMedia    `json:"data,omitempty"`
	Error       json.RawMessage `json:"error,omitempty"`
	Message     string          `json:"message,omitempty"`
	CreatedAt   int64           `json:"created_at,omitempty"`
	CompletedAt int64           `json:"completed_at,omitempty"`
}

type nestedMedia struct {
	ID         string          `json:"id,omitempty"`
	TaskID     string          `json:"task_id,omitempty"`
	URL        string          `json:"url,omitempty"`
	VideoURL   string          `json:"video_url,omitempty"`
	ContentURL string          `json:"content_url,omitempty"`
	Duration   json.RawMessage `json:"duration,omitempty"`
	Seconds    json.RawMessage `json:"seconds,omitempty"`
}

type responseError struct {
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
	Type    string `json:"type,omitempty"`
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

func (a *TaskAdaptor) Init(info *relaycommon.RelayInfo) {
	a.baseURL = normalizeRoot(info.ChannelBaseUrl)
	a.apiKey = info.ApiKey
}

func (a *TaskAdaptor) ValidateRequestAndSetAction(c *gin.Context, info *relaycommon.RelayInfo) *dto.TaskError {
	if taskErr := relaycommon.ValidateBasicTaskRequest(c, info, constant.TaskActionGenerate); taskErr != nil {
		return taskErr
	}
	req, err := relaycommon.GetTaskRequest(c)
	if err != nil {
		return service.TaskErrorWrapperLocal(err, "invalid_request", http.StatusBadRequest)
	}
	modelName := resolveModelName(info, req)
	if _, err := BuildSubmitPayload(modelName, req); err != nil {
		return service.TaskErrorWrapperLocal(err, "invalid_request", http.StatusBadRequest)
	}
	return nil
}

func (a *TaskAdaptor) BuildRequestURL(_ *relaycommon.RelayInfo) (string, error) {
	return a.baseURL + submitPath, nil
}

func (a *TaskAdaptor) BuildRequestHeader(_ *gin.Context, req *http.Request, _ *relaycommon.RelayInfo) error {
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+a.apiKey)
	req.Header.Set("User-Agent", userAgent)
	return nil
}

func (a *TaskAdaptor) BuildRequestBody(c *gin.Context, info *relaycommon.RelayInfo) (io.Reader, error) {
	req, err := relaycommon.GetTaskRequest(c)
	if err != nil {
		return nil, err
	}
	modelName := resolveModelName(info, req)
	payload, err := BuildSubmitPayload(modelName, req)
	if err != nil {
		return nil, err
	}
	data, err := common.Marshal(payload)
	if err != nil {
		return nil, err
	}
	return bytes.NewReader(data), nil
}

func (a *TaskAdaptor) DoRequest(c *gin.Context, info *relaycommon.RelayInfo, requestBody io.Reader) (*http.Response, error) {
	return channel.DoTaskApiRequest(a, c, info, requestBody)
}

func (a *TaskAdaptor) DoResponse(c *gin.Context, resp *http.Response, info *relaycommon.RelayInfo) (taskID string, taskData []byte, taskErr *dto.TaskError) {
	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", nil, service.TaskErrorWrapper(err, "read_response_body_failed", http.StatusInternalServerError)
	}
	_ = resp.Body.Close()

	var submitted taskResponse
	if err := common.Unmarshal(responseBody, &submitted); err != nil {
		return "", nil, service.TaskErrorWrapper(fmt.Errorf("unmarshal ModelHub response failed: %w", err), "unmarshal_response_body_failed", http.StatusInternalServerError)
	}
	resolvedID := submitted.taskID()
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices || resolvedID == "" {
		message, _ := submitted.errorDetails()
		if message == "" {
			message = fmt.Sprintf("ModelHub submit failed with HTTP %d", resp.StatusCode)
		}
		statusCode := resp.StatusCode
		if statusCode >= http.StatusOK && statusCode < http.StatusMultipleChoices {
			statusCode = http.StatusBadGateway
		}
		return "", nil, service.TaskErrorWrapper(errors.New(message), "modelhub_submit_failed", statusCode)
	}

	result := dto.NewOpenAIVideo()
	result.ID = info.PublicTaskID
	result.TaskID = info.PublicTaskID
	result.CreatedAt = time.Now().Unix()
	result.Model = info.OriginModelName
	c.JSON(http.StatusOK, result)
	return resolvedID, responseBody, nil
}

func (a *TaskAdaptor) FetchTask(baseURL, key string, body map[string]any, proxy string) (*http.Response, error) {
	taskID, ok := body["task_id"].(string)
	if !ok || strings.TrimSpace(taskID) == "" {
		return nil, errors.New("invalid task_id")
	}
	pollURL := normalizeRoot(baseURL) + pollPath + "/" + url.PathEscape(strings.TrimSpace(taskID))
	req, err := http.NewRequest(http.MethodGet, pollURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("User-Agent", userAgent)
	client, err := service.GetHttpClientWithProxy(proxy)
	if err != nil {
		return nil, fmt.Errorf("new proxy http client failed: %w", err)
	}
	if client == nil {
		client = http.DefaultClient
	}
	return client.Do(req)
}

func (a *TaskAdaptor) ParseTaskResult(respBody []byte) (*relaycommon.TaskInfo, error) {
	var response taskResponse
	if err := common.Unmarshal(respBody, &response); err != nil {
		return nil, fmt.Errorf("unmarshal ModelHub task result failed: %w", err)
	}
	info := &relaycommon.TaskInfo{Progress: parseProgressString(response.Progress)}
	switch strings.ToLower(strings.TrimSpace(response.Status)) {
	case "queued", "in_queue", "pending", "not_start", "submitted":
		info.Status = model.TaskStatusQueued
	case "processing", "in_progress", "running":
		info.Status = model.TaskStatusInProgress
	case "success", "completed", "succeeded", "done":
		info.Status = model.TaskStatusSuccess
		info.Progress = taskcommon.ProgressComplete
		info.Url = response.resultURL()
		if info.Url == "" {
			return nil, fmt.Errorf("ModelHub task %q completed without a result video URL", response.taskID())
		}
	case "failed", "cancelled", "canceled", "blocked", "error", "expired":
		info.Status = model.TaskStatusFailure
		info.Progress = taskcommon.ProgressComplete
		message, _ := response.errorDetails()
		if message == "" {
			message = response.Status
		}
		info.Reason = message
	default:
		if message, _ := response.errorDetails(); message != "" {
			info.Status = model.TaskStatusFailure
			info.Progress = taskcommon.ProgressComplete
			info.Reason = message
		} else {
			return nil, fmt.Errorf("ModelHub task %q returned unknown status %q", response.taskID(), response.Status)
		}
	}
	return info, nil
}

func (a *TaskAdaptor) ConvertToOpenAIVideo(originTask *model.Task) ([]byte, error) {
	result := dto.NewOpenAIVideo()
	result.ID = originTask.TaskID
	result.TaskID = originTask.TaskID
	result.Model = originTask.Properties.OriginModelName
	result.Status = originTask.Status.ToVideoStatus()
	result.SetProgressStr(originTask.Progress)
	result.CreatedAt = originTask.CreatedAt
	result.CompletedAt = originTask.UpdatedAt
	if urlStr := strings.TrimSpace(originTask.GetResultURL()); urlStr != "" {
		result.SetMetadata("url", urlStr)
	}
	if len(originTask.Data) > 0 {
		var response taskResponse
		if common.Unmarshal(originTask.Data, &response) == nil {
			if seconds := response.secondsString(); seconds != "" {
				result.Seconds = seconds
			}
			if size := response.sizeString(); size != "" {
				result.Size = size
			}
			if urlStr := response.resultURL(); urlStr != "" {
				result.SetMetadata("url", urlStr)
			}
			if originTask.Status == model.TaskStatusFailure {
				if message, code := response.errorDetails(); message != "" {
					result.Error = &dto.OpenAIVideoError{Message: message, Code: code}
				}
			}
		}
	}
	if originTask.Status == model.TaskStatusFailure && result.Error == nil && strings.TrimSpace(originTask.FailReason) != "" {
		result.Error = &dto.OpenAIVideoError{Message: strings.TrimSpace(originTask.FailReason)}
	}
	return common.Marshal(result)
}

func (a *TaskAdaptor) GetModelList() []string { return ModelList }

func (a *TaskAdaptor) GetChannelName() string { return ChannelName }

// BuildSubmitPayload converts a normalized New API TaskSubmitReq into ModelHub's
// native POST /v1/videos/generations JSON contract verified against GET /v1/models.
func BuildSubmitPayload(modelName string, req relaycommon.TaskSubmitReq) (map[string]any, error) {
	modelName = strings.TrimSpace(modelName)
	if modelName == "" {
		return nil, errors.New("modelhub: model is required")
	}
	prompt := strings.TrimSpace(req.Prompt)
	if prompt == "" {
		return nil, fmt.Errorf("modelhub %s: prompt is required", modelName)
	}

	duration, err := resolveDuration(req)
	if err != nil {
		return nil, fmt.Errorf("modelhub %s: %w", modelName, err)
	}

	ratio, err := resolveRatio(req)
	if err != nil {
		return nil, fmt.Errorf("modelhub %s: %w", modelName, err)
	}

	resolution, err := resolveResolution(req)
	if err != nil {
		return nil, fmt.Errorf("modelhub %s: %w", modelName, err)
	}

	images := collectUniqueStrings(
		[]string{req.StartFrame, req.EndFrame, req.Image, req.InputReference},
		req.Images,
		req.ReferenceImages,
		req.Urls,
	)
	videos := collectVideoURLs(req)
	audios := collectUniqueStrings(req.ReferenceAudios, req.Audios)

	functionMode, err := resolveFunctionMode(modelName, req, len(images)+len(videos)+len(audios) > 0)
	if err != nil {
		return nil, fmt.Errorf("modelhub %s: %w", modelName, err)
	}

	payload := map[string]any{
		"model":    modelName,
		"prompt":   prompt,
		"duration": duration,
		"ratio":    ratio,
	}
	if resolution != "" {
		payload["resolution"] = resolution
	}
	if functionMode != "" {
		payload["functionMode"] = functionMode
	}

	for idx, img := range images {
		payload[fmt.Sprintf("image_file_%d", idx+1)] = img
	}
	for idx, vid := range videos {
		payload[fmt.Sprintf("video_file_%d", idx+1)] = vid
	}
	for idx, aud := range audios {
		payload[fmt.Sprintf("audio_file_%d", idx+1)] = aud
	}

	if generateAudio := extractGenerateAudio(req.Metadata); generateAudio != nil {
		payload["generate_audio"] = *generateAudio
	}

	return payload, nil
}

func resolveModelName(info *relaycommon.RelayInfo, req relaycommon.TaskSubmitReq) string {
	if info != nil {
		if m := strings.TrimSpace(info.UpstreamModelName); m != "" {
			return m
		}
	}
	if m := strings.TrimSpace(req.Model); m != "" {
		return m
	}
	if info != nil {
		return strings.TrimSpace(info.OriginModelName)
	}
	return ""
}

func resolveDuration(req relaycommon.TaskSubmitReq) (int, error) {
	duration := req.Duration
	if duration <= 0 && strings.TrimSpace(req.Seconds) != "" {
		parsed, err := strconv.Atoi(strings.TrimSpace(req.Seconds))
		if err != nil {
			return 0, errors.New("seconds must be an integer")
		}
		duration = parsed
	}
	if duration <= 0 {
		if metaDuration, ok, err := extractMetaInt(req.Metadata, "duration", "seconds"); err != nil {
			return 0, err
		} else if ok {
			duration = metaDuration
		}
	}
	if duration <= 0 {
		duration = defaultVideoDurationS
	}
	if duration < 1 || duration > 60 {
		return 0, fmt.Errorf("duration must be between 1 and 60 seconds, got %d", duration)
	}
	return duration, nil
}

func resolveRatio(req relaycommon.TaskSubmitReq) (string, error) {
	raw := strings.TrimSpace(req.AspectRatio)
	if raw == "" {
		raw = extractMetaString(req.Metadata, "ratio", "aspect_ratio", "aspectRatio")
	}
	if raw != "" {
		normalized := strings.ToLower(raw)
		if _, ok := validRatios[normalized]; !ok {
			return "", fmt.Errorf("unsupported ratio %q", raw)
		}
		return normalized, nil
	}

	if size := strings.TrimSpace(req.Size); size != "" {
		lowerSize := strings.ToLower(size)
		if _, ok := validRatios[lowerSize]; ok {
			return lowerSize, nil
		}
		if mapped, ok := pixelSizeToVideoRatio(lowerSize); ok {
			return mapped, nil
		}
	}
	return defaultVideoRatio, nil
}

func resolveResolution(req relaycommon.TaskSubmitReq) (string, error) {
	raw := strings.TrimSpace(req.Resolution)
	if raw == "" {
		raw = extractMetaString(req.Metadata, "resolution")
	}
	if raw != "" {
		normalized := strings.ToLower(raw)
		if _, ok := validResolutions[normalized]; !ok {
			return "", fmt.Errorf("unsupported resolution %q", raw)
		}
		return normalized, nil
	}
	if size := strings.TrimSpace(req.Size); size != "" {
		if mapped := pixelSizeToResolution(strings.ToLower(size)); mapped != "" {
			return mapped, nil
		}
	}
	return "", nil
}

func resolveFunctionMode(modelName string, req relaycommon.TaskSubmitReq, hasMedia bool) (string, error) {
	raw := strings.TrimSpace(req.Mode)
	if raw == "" {
		raw = extractMetaString(req.Metadata, "functionMode", "function_mode", "mode")
	}
	if raw != "" {
		switch strings.ToLower(raw) {
		case "first_last_frames", "keyframe":
			return "first_last_frames", nil
		case "omni_reference", "agentic", "reference":
			return "omni_reference", nil
		default:
			return "", fmt.Errorf("unsupported functionMode %q", raw)
		}
	}
	if strings.TrimSpace(req.StartFrame) != "" || strings.TrimSpace(req.EndFrame) != "" {
		return "first_last_frames", nil
	}
	if _, ok := firstLastFramesOnlyModels[strings.ToLower(strings.TrimSpace(modelName))]; ok {
		return "first_last_frames", nil
	}
	if hasMedia {
		// Per ModelHub contract, multi-image inputs default to omni_reference
		// and never guess first_last_frames implicitly.
		return "omni_reference", nil
	}
	return "", nil
}

func pixelSizeToVideoRatio(size string) (string, bool) {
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
		{"16:9", 16.0 / 9.0},
		{"9:16", 9.0 / 16.0},
		{"1:1", 1.0},
		{"4:3", 4.0 / 3.0},
		{"3:4", 3.0 / 4.0},
		{"21:9", 21.0 / 9.0},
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
	if bestLabel != "" && bestDiff/bestRatio <= 0.02 {
		return bestLabel, true
	}
	return "", false
}

func pixelSizeToResolution(size string) string {
	switch {
	case strings.Contains(size, "2160") || strings.Contains(size, "3840"):
		return "4k"
	case strings.Contains(size, "1080") || strings.Contains(size, "1792") || strings.Contains(size, "1920"):
		return "1080p"
	case strings.Contains(size, "720") || strings.Contains(size, "1280"):
		return "720p"
	case strings.Contains(size, "480"):
		return "480p"
	default:
		return ""
	}
}

func extractMetaString(meta map[string]interface{}, keys ...string) string {
	if len(meta) == 0 {
		return ""
	}
	for _, key := range keys {
		if raw, ok := meta[key]; ok {
			if s, ok := raw.(string); ok {
				if trimmed := strings.TrimSpace(s); trimmed != "" {
					return trimmed
				}
			}
		}
	}
	return ""
}

func extractMetaInt(meta map[string]interface{}, keys ...string) (int, bool, error) {
	if len(meta) == 0 {
		return 0, false, nil
	}
	for _, key := range keys {
		raw, ok := meta[key]
		if !ok || raw == nil {
			continue
		}
		switch v := raw.(type) {
		case int:
			return v, true, nil
		case int64:
			return int(v), true, nil
		case float64:
			if v != math.Trunc(v) {
				return 0, false, fmt.Errorf("metadata.%s must be an integer", key)
			}
			return int(v), true, nil
		case string:
			trimmed := strings.TrimSpace(v)
			if trimmed == "" {
				continue
			}
			parsed, err := strconv.Atoi(trimmed)
			if err != nil {
				return 0, false, fmt.Errorf("metadata.%s must be an integer", key)
			}
			return parsed, true, nil
		default:
			return 0, false, fmt.Errorf("metadata.%s must be an integer", key)
		}
	}
	return 0, false, nil
}

func extractGenerateAudio(meta map[string]interface{}) *bool {
	if len(meta) == 0 {
		return nil
	}
	for _, key := range []string{"generate_audio", "generateAudio", "with_audio"} {
		if raw, ok := meta[key]; ok {
			if b, ok := raw.(bool); ok {
				val := b
				return &val
			}
		}
	}
	return nil
}

func collectVideoURLs(req relaycommon.TaskSubmitReq) []string {
	structured := make([]string, 0, len(req.VideoReferences))
	for _, ref := range req.VideoReferences {
		structured = append(structured, ref.URL)
	}
	return collectUniqueStrings(req.ReferenceVideos, structured)
}

func collectUniqueStrings(groups ...[]string) []string {
	var out []string
	seen := make(map[string]struct{})
	for _, group := range groups {
		for _, item := range group {
			trimmed := strings.TrimSpace(item)
			if trimmed == "" {
				continue
			}
			if _, ok := seen[trimmed]; ok {
				continue
			}
			seen[trimmed] = struct{}{}
			out = append(out, trimmed)
		}
	}
	return out
}

func (r *taskResponse) taskID() string {
	if r == nil {
		return ""
	}
	for _, candidate := range []string{r.TaskID, r.ID, r.VideoID} {
		if trimmed := strings.TrimSpace(candidate); trimmed != "" {
			return trimmed
		}
	}
	if r.Data != nil {
		for _, candidate := range []string{r.Data.TaskID, r.Data.ID} {
			if trimmed := strings.TrimSpace(candidate); trimmed != "" {
				return trimmed
			}
		}
	}
	return ""
}

func (r *taskResponse) resultURL() string {
	if r == nil {
		return ""
	}
	for _, nested := range []*nestedMedia{r.Result, r.Content, r.Output, r.Data} {
		if nested == nil {
			continue
		}
		for _, candidate := range []string{nested.URL, nested.VideoURL, nested.ContentURL} {
			if trimmed := strings.TrimSpace(candidate); trimmed != "" {
				return trimmed
			}
		}
	}
	for _, candidate := range []string{r.URL, r.VideoURL, r.ContentURL} {
		if trimmed := strings.TrimSpace(candidate); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func (r *taskResponse) errorDetails() (string, string) {
	if r == nil {
		return "", ""
	}
	if len(r.Error) > 0 && string(r.Error) != "null" {
		var obj responseError
		if common.Unmarshal(r.Error, &obj) == nil && strings.TrimSpace(obj.Message) != "" {
			return strings.TrimSpace(obj.Message), strings.TrimSpace(obj.Code)
		}
		var plain string
		if common.Unmarshal(r.Error, &plain) == nil && strings.TrimSpace(plain) != "" {
			return strings.TrimSpace(plain), ""
		}
	}
	return strings.TrimSpace(r.Message), ""
}

func (r *taskResponse) secondsString() string {
	if r == nil {
		return ""
	}
	candidates := []json.RawMessage{r.Seconds, r.Duration}
	if r.Result != nil {
		candidates = append(candidates, r.Result.Seconds, r.Result.Duration)
	}
	if r.Data != nil {
		candidates = append(candidates, r.Data.Seconds, r.Data.Duration)
	}
	for _, raw := range candidates {
		if s := rawDurationToString(raw); s != "" {
			return s
		}
	}
	return ""
}

func (r *taskResponse) sizeString() string {
	if r == nil {
		return ""
	}
	if s := strings.TrimSpace(r.Size); s != "" {
		return s
	}
	if s := strings.TrimSpace(r.Ratio); s != "" {
		return s
	}
	return strings.TrimSpace(r.Resolution)
}

func rawDurationToString(raw json.RawMessage) string {
	if len(raw) == 0 || string(raw) == "null" {
		return ""
	}
	var asInt int
	if common.Unmarshal(raw, &asInt) == nil && asInt > 0 {
		return strconv.Itoa(asInt)
	}
	var asFloat float64
	if common.Unmarshal(raw, &asFloat) == nil && asFloat > 0 {
		return strconv.Itoa(int(math.Round(asFloat)))
	}
	var asStr string
	if common.Unmarshal(raw, &asStr) == nil {
		return strings.TrimSpace(asStr)
	}
	return ""
}

func parseProgressString(raw json.RawMessage) string {
	if len(raw) == 0 || string(raw) == "null" {
		return taskcommon.ProgressQueued
	}
	var asInt int
	if common.Unmarshal(raw, &asInt) == nil {
		if asInt <= 0 {
			return taskcommon.ProgressQueued
		}
		if asInt >= 100 {
			return taskcommon.ProgressComplete
		}
		return fmt.Sprintf("%d%%", asInt)
	}
	var asFloat float64
	if common.Unmarshal(raw, &asFloat) == nil {
		n := int(math.Round(asFloat))
		if n <= 0 {
			return taskcommon.ProgressQueued
		}
		if n >= 100 {
			return taskcommon.ProgressComplete
		}
		return fmt.Sprintf("%d%%", n)
	}
	var asStr string
	if common.Unmarshal(raw, &asStr) == nil {
		trimmed := strings.TrimSpace(asStr)
		if trimmed == "" {
			return taskcommon.ProgressQueued
		}
		if strings.HasSuffix(trimmed, "%") {
			return trimmed
		}
		return trimmed + "%"
	}
	return taskcommon.ProgressQueued
}
