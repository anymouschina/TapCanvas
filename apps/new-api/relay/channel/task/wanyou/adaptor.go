package wanyou

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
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
	ChannelName           = "wanyou"
	defaultBaseURL        = "https://lxmone.xyz"
	protocolASubmitPath   = "/v1/videos"
	protocolBSubmitPath   = "/v1/videos/generations"
	defaultVideoPollPath  = "/v1/videos"
	defaultVideoDurationS = 5
)

// ModelList lists curated flagship video models available on lxmone.xyz.
// Any upstream model ID published in https://lxmone.xyz/api/v1/docs/model-catalog
// is accepted transparently so newly released models require no code changes.
var ModelList = []string{
	"seedance2.5-720s",
	"seedance2.5-480s",
	"seedance2.5-720c",
	"seedance-2.5-flash",
	"seedance-2.0",
	"seedance-2.0-fast",
	"seedance-2.0-mini",
	"wan3.0-video",
	"wan3.0-video-s",
	"wan3.0-fixed",
	"happywan",
	"happywan-fixed",
	"minimax-h3-8s",
	"minimax-h3-15s",
	"minimax-h3-30s",
	"kling-4.0-flash",
	"kling-4.5",
	"pixverse-v7",
	"muse2-video",
	"muse2-video-c",
	"gemini-omni-1.2-flash",
	"grok-imagine-video-1.5",
	"seedance-2-0-fast-hc",
	"seedance-2-5-hc",
	"minimax-h3-b",
	"minimax-h3-c",
}

var (
	nativeAssetsModels = map[string]struct{}{
		"seedance2.5-480":  {},
		"seedance2.5-480s": {},
		"seedance2.5-720":  {},
		"seedance2.5-720s": {},
		"seedance2.5-720c": {},
	}
	protocolBModels = map[string]struct{}{
		"seedance-2-0-hc":             {},
		"seedance-2-0-fast-hc":        {},
		"seedance-2-0-mini-hc":        {},
		"seedance-2-5-hc":             {},
		"minimax-h3-b":                {},
		"minimax-h3-c":                {},
		"grok-imagine-video-1.5-fast": {},
		"grok-imagine-video-1.5-lite": {},
		"grok-imagine-video-1.5（按次）":  {},
	}
)

type TaskAdaptor struct {
	taskcommon.BaseBilling
	apiKey  string
	baseURL string
}

type nativeAsset struct {
	Category   string `json:"category"`
	URL        string `json:"url,omitempty"`
	DataBase64 string `json:"data_base64,omitempty"`
}

type nativeAssetsPayload struct {
	Model    string        `json:"model"`
	Prompt   string        `json:"prompt"`
	Duration int           `json:"duration"`
	Size     string        `json:"size,omitempty"`
	Assets   []nativeAsset `json:"assets"`
}

type standardVideoPayload struct {
	Model           string   `json:"model"`
	Prompt          string   `json:"prompt"`
	Seconds         string   `json:"seconds,omitempty"`
	Duration        int      `json:"duration,omitempty"`
	Size            string   `json:"size,omitempty"`
	AspectRatio     string   `json:"aspect_ratio,omitempty"`
	Resolution      string   `json:"resolution,omitempty"`
	FirstFrameURL   string   `json:"first_frame_url,omitempty"`
	LastFrameURL    string   `json:"last_frame_url,omitempty"`
	ReferenceImages []string `json:"reference_images,omitempty"`
	ReferenceVideos []string `json:"reference_videos,omitempty"`
	ReferenceAudios []string `json:"reference_audios,omitempty"`
	Seed            *int     `json:"seed,omitempty"`
	N               *int     `json:"n,omitempty"`
	GenerateAudio   *bool    `json:"generate_audio,omitempty"`
}

type videoResponse struct {
	ID          string         `json:"id,omitempty"`
	TaskID      string         `json:"task_id,omitempty"`
	VideoID     string         `json:"video_id,omitempty"`
	Status      string         `json:"status,omitempty"`
	Model       string         `json:"model,omitempty"`
	Progress    int            `json:"progress,omitempty"`
	URL         string         `json:"url,omitempty"`
	VideoURL    string         `json:"video_url,omitempty"`
	ContentURL  string         `json:"content_url,omitempty"`
	Seconds     string         `json:"seconds,omitempty"`
	Size        string         `json:"size,omitempty"`
	Content     *nestedMedia   `json:"content,omitempty"`
	Output      *nestedMedia   `json:"output,omitempty"`
	Metadata    *nestedMedia   `json:"metadata,omitempty"`
	Data        *nestedMedia   `json:"data,omitempty"`
	Result      *nestedMedia   `json:"result,omitempty"`
	Error       *responseError `json:"error,omitempty"`
	Message     string         `json:"message,omitempty"`
	CreatedAt   int64          `json:"created_at,omitempty"`
	CompletedAt int64          `json:"completed_at,omitempty"`
}

type nestedMedia struct {
	ID         string `json:"id,omitempty"`
	TaskID     string `json:"task_id,omitempty"`
	URL        string `json:"url,omitempty"`
	VideoURL   string `json:"video_url,omitempty"`
	ContentURL string `json:"content_url,omitempty"`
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

func isNativeAssetsModel(modelName string) bool {
	_, ok := nativeAssetsModels[strings.ToLower(strings.TrimSpace(modelName))]
	return ok
}

func isProtocolBModel(modelName string) bool {
	_, ok := protocolBModels[strings.ToLower(strings.TrimSpace(modelName))]
	return ok
}

func submitPathForModel(modelName string) string {
	if isProtocolBModel(modelName) {
		return protocolBSubmitPath
	}
	return protocolASubmitPath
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

func (a *TaskAdaptor) BuildRequestURL(info *relaycommon.RelayInfo) (string, error) {
	modelName := ""
	if info != nil {
		modelName = strings.TrimSpace(info.UpstreamModelName)
		if modelName == "" {
			modelName = strings.TrimSpace(info.OriginModelName)
		}
	}
	return a.baseURL + submitPathForModel(modelName), nil
}

func (a *TaskAdaptor) BuildRequestHeader(_ *gin.Context, req *http.Request, _ *relaycommon.RelayInfo) error {
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+a.apiKey)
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

	var submitted videoResponse
	if err := common.Unmarshal(responseBody, &submitted); err != nil {
		return "", nil, service.TaskErrorWrapper(fmt.Errorf("unmarshal WanYou response failed: %w", err), "unmarshal_response_body_failed", http.StatusInternalServerError)
	}
	resolvedID := submitted.taskID()
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices || resolvedID == "" {
		message := submitted.errorMessage()
		if message == "" {
			message = fmt.Sprintf("WanYou submit failed with HTTP %d", resp.StatusCode)
		}
		return "", nil, service.TaskErrorWrapper(errors.New(message), "wanyou_submit_failed", resp.StatusCode)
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
	pollURL := normalizeRoot(baseURL) + defaultVideoPollPath + "/" + url.PathEscape(strings.TrimSpace(taskID))
	req, err := http.NewRequest(http.MethodGet, pollURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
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
	var response videoResponse
	if err := common.Unmarshal(respBody, &response); err != nil {
		return nil, fmt.Errorf("unmarshal WanYou task result failed: %w", err)
	}
	info := &relaycommon.TaskInfo{Progress: progressString(response.Progress)}
	switch strings.ToLower(strings.TrimSpace(response.Status)) {
	case "queued", "pending", "submitted":
		info.Status = model.TaskStatusQueued
	case "in_progress", "processing", "running":
		info.Status = model.TaskStatusInProgress
	case "completed", "succeeded", "success", "done":
		info.Status = model.TaskStatusSuccess
		info.Progress = taskcommon.ProgressComplete
		info.Url = response.resultURL()
		if info.Url == "" {
			return nil, fmt.Errorf("WanYou task %q completed without a result video URL", response.taskID())
		}
	case "failed", "error", "cancelled", "canceled", "expired":
		info.Status = model.TaskStatusFailure
		info.Progress = taskcommon.ProgressComplete
		info.Reason = response.errorMessage()
		if info.Reason == "" {
			info.Reason = response.Status
		}
	default:
		if message := response.errorMessage(); message != "" {
			info.Status = model.TaskStatusFailure
			info.Progress = taskcommon.ProgressComplete
			info.Reason = message
		} else {
			return nil, fmt.Errorf("WanYou task %q returned unknown status %q", response.taskID(), response.Status)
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
		var response videoResponse
		if common.Unmarshal(originTask.Data, &response) == nil {
			if response.Seconds != "" {
				result.Seconds = response.Seconds
			}
			if response.Size != "" {
				result.Size = response.Size
			}
			if urlStr := response.resultURL(); urlStr != "" {
				result.SetMetadata("url", urlStr)
			}
			if message := response.errorMessage(); message != "" && originTask.Status == model.TaskStatusFailure {
				code := ""
				if response.Error != nil {
					code = strings.TrimSpace(response.Error.Code)
				}
				result.Error = &dto.OpenAIVideoError{Message: message, Code: code}
			}
		}
	}
	return common.Marshal(result)
}

func (a *TaskAdaptor) GetModelList() []string { return ModelList }

func (a *TaskAdaptor) GetChannelName() string { return ChannelName }

func BuildSubmitPayload(modelName string, req relaycommon.TaskSubmitReq) (any, error) {
	modelName = strings.TrimSpace(modelName)
	if modelName == "" {
		return nil, errors.New("wanyou: model is required")
	}
	prompt := strings.TrimSpace(req.Prompt)
	if prompt == "" {
		return nil, fmt.Errorf("wanyou %s: prompt is required", modelName)
	}

	duration, err := resolveDuration(req)
	if err != nil {
		return nil, fmt.Errorf("wanyou %s: %w", modelName, err)
	}

	images := collectUniqueStrings(
		[]string{req.StartFrame, req.EndFrame, req.Image, req.InputReference},
		req.Images,
		req.ReferenceImages,
		req.Urls,
	)
	videos := collectVideoURLs(req)
	audios := collectUniqueStrings(req.ReferenceAudios, req.Audios)

	aspectRatio := resolveAspectRatio(req)
	resolution := strings.TrimSpace(req.Resolution)

	if isNativeAssetsModel(modelName) {
		assets := make([]nativeAsset, 0, len(images)+len(videos)+len(audios))
		for _, img := range images {
			assets = append(assets, toNativeAsset("image", img))
		}
		for _, vid := range videos {
			assets = append(assets, toNativeAsset("video", vid))
		}
		for _, aud := range audios {
			assets = append(assets, toNativeAsset("audio", aud))
		}
		if len(images)+len(videos) == 0 {
			return nil, fmt.Errorf("wanyou %s: native assets models require at least one reference image or video", modelName)
		}
		return nativeAssetsPayload{
			Model:    modelName,
			Prompt:   ensureSeedancePromptTags(prompt, len(images), len(videos), len(audios)),
			Duration: duration,
			Size:     aspectRatio,
			Assets:   assets,
		}, nil
	}

	refImages := collectUniqueStrings(
		[]string{req.Image, req.InputReference},
		req.Images,
		req.ReferenceImages,
		req.Urls,
	)
	payload := standardVideoPayload{
		Model:           modelName,
		Prompt:          prompt,
		Seconds:         strconv.Itoa(duration),
		Duration:        duration,
		Size:            strings.TrimSpace(req.Size),
		AspectRatio:     aspectRatio,
		Resolution:      resolution,
		FirstFrameURL:   strings.TrimSpace(req.StartFrame),
		LastFrameURL:    strings.TrimSpace(req.EndFrame),
		ReferenceImages: refImages,
		ReferenceVideos: videos,
		ReferenceAudios: audios,
		Seed:            req.Seed,
		N:               req.N,
		GenerateAudio:   extractGenerateAudio(req.Metadata),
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
		duration = defaultVideoDurationS
	}
	if duration < 1 || duration > 60 {
		return 0, fmt.Errorf("duration must be between 1 and 60 seconds, got %d", duration)
	}
	return duration, nil
}

func resolveAspectRatio(req relaycommon.TaskSubmitReq) string {
	if ar := strings.TrimSpace(req.AspectRatio); ar != "" {
		return ar
	}
	if sz := strings.TrimSpace(req.Size); strings.Contains(sz, ":") {
		return sz
	}
	return "16:9"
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

func toNativeAsset(category, value string) nativeAsset {
	trimmed := strings.TrimSpace(value)
	if strings.HasPrefix(strings.ToLower(trimmed), "data:") {
		if idx := strings.Index(trimmed, ";base64,"); idx >= 0 {
			return nativeAsset{
				Category:   category,
				DataBase64: trimmed[idx+len(";base64,"):],
			}
		}
	}
	return nativeAsset{
		Category: category,
		URL:      trimmed,
	}
}

func ensureSeedancePromptTags(prompt string, imageCount, videoCount, audioCount int) string {
	missing := make([]string, 0, imageCount+videoCount+audioCount)
	for i := 1; i <= imageCount; i++ {
		pattern := regexp.MustCompile(fmt.Sprintf(`(?i)@(image|图)\s*%d(\D|$)`, i))
		if !pattern.MatchString(prompt) {
			missing = append(missing, fmt.Sprintf("@image%d", i))
		}
	}
	for i := 1; i <= videoCount; i++ {
		pattern := regexp.MustCompile(fmt.Sprintf(`(?i)@(video|视频)\s*%d(\D|$)`, i))
		if !pattern.MatchString(prompt) {
			missing = append(missing, fmt.Sprintf("@video%d", i))
		}
	}
	for i := 1; i <= audioCount; i++ {
		pattern := regexp.MustCompile(fmt.Sprintf(`(?i)@(audio|音频)\s*%d(\D|$)`, i))
		if !pattern.MatchString(prompt) {
			missing = append(missing, fmt.Sprintf("@audio%d", i))
		}
	}
	if len(missing) == 0 {
		return prompt
	}
	return fmt.Sprintf("Using %s as reference: %s", strings.Join(missing, ", "), prompt)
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

func (r *videoResponse) taskID() string {
	if r == nil {
		return ""
	}
	for _, candidate := range []string{r.ID, r.TaskID, r.VideoID} {
		if trimmed := strings.TrimSpace(candidate); trimmed != "" {
			return trimmed
		}
	}
	if r.Data != nil {
		for _, candidate := range []string{r.Data.ID, r.Data.TaskID} {
			if trimmed := strings.TrimSpace(candidate); trimmed != "" {
				return trimmed
			}
		}
	}
	return ""
}

func (r *videoResponse) resultURL() string {
	if r == nil {
		return ""
	}
	for _, candidate := range []string{r.URL, r.VideoURL, r.ContentURL} {
		if trimmed := strings.TrimSpace(candidate); trimmed != "" {
			return trimmed
		}
	}
	for _, nested := range []*nestedMedia{r.Content, r.Output, r.Metadata, r.Data, r.Result} {
		if nested == nil {
			continue
		}
		for _, candidate := range []string{nested.VideoURL, nested.URL, nested.ContentURL} {
			if trimmed := strings.TrimSpace(candidate); trimmed != "" {
				return trimmed
			}
		}
	}
	return ""
}

func (r *videoResponse) errorMessage() string {
	if r == nil {
		return ""
	}
	if r.Error != nil && strings.TrimSpace(r.Error.Message) != "" {
		return strings.TrimSpace(r.Error.Message)
	}
	return strings.TrimSpace(r.Message)
}

func progressString(progress int) string {
	if progress <= 0 {
		return taskcommon.ProgressQueued
	}
	if progress >= 100 {
		return taskcommon.ProgressComplete
	}
	return fmt.Sprintf("%d%%", progress)
}
