// Package haryai submits and polls the video models of HaryAI (https://haryai.com), a
// third-party multi-model API gateway. Seedance and Kling use the ModelArk task format and
// HappyWan and Wan the DashScope one, so replies are read by the doubao and ali adaptors.
package haryai

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay/channel"
	haryaiimage "github.com/QuantumNous/new-api/relay/channel/haryai"
	"github.com/QuantumNous/new-api/relay/channel/task/ali"
	"github.com/QuantumNous/new-api/relay/channel/task/doubao"
	"github.com/QuantumNous/new-api/relay/channel/task/taskcommon"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const (
	arkTasksPath        = "/api/v3/contents/generations/tasks"
	dashScopeSubmitPath = "/api/v1/services/aigc/video-generation/video-synthesis"
	// dashScopeTaskPrefix marks stored upstream ids of DashScope tasks: a poll knows the id
	// but not the model.
	dashScopeTaskPrefix = "dashscope:"
)

var ModelList = []string{
	"doubao-seedance-2-6-261215",
	"doubao-seedance-2-6-flash-261215",
	"doubao-seedance-2-5-260628",
	"doubao-seedance-2-5-flash-261115",
	"doubao-seedance-2-0-260128",
	"doubao-seedance-2-0-fast-260128",
	"doubao-seedance-2-0-mini-260615",
	"dreamina-seedance-2-6-261215",
	"dreamina-seedance-2-6-flash-261215",
	"dreamina-seedance-2-5-260628",
	"dreamina-seedance-2-5-flash-261115",
	"dreamina-seedance-2-0-260128",
	"dreamina-seedance-2-0-fast-260128",
	"dreamina-seedance-2-0-mini-260615",
	"kling-4.5-preview-cn",
	"kling-4.5-preview",
	"happywan",
	"happywan-unlock",
	"wan3.0-video",
}

type TaskAdaptor struct {
	taskcommon.BaseBilling
	ark       doubao.TaskAdaptor
	dashScope ali.TaskAdaptor
	apiKey    string
	baseURL   string
}

type arkPayload struct {
	Model         string               `json:"model"`
	Content       []doubao.ContentItem `json:"content"`
	Duration      int                  `json:"duration"`
	Resolution    string               `json:"resolution,omitempty"`
	Ratio         string               `json:"ratio,omitempty"`
	GenerateAudio *bool                `json:"generate_audio,omitempty"`
	Watermark     *bool                `json:"watermark,omitempty"`
	Seed          *int                 `json:"seed,omitempty"`
}

type dashScopePayload struct {
	Model      string              `json:"model"`
	Input      dashScopeInput      `json:"input"`
	Parameters dashScopeParameters `json:"parameters"`
}

type dashScopeInput struct {
	Prompt string           `json:"prompt"`
	Media  []dashScopeMedia `json:"media,omitempty"`
}

type dashScopeMedia struct {
	Type string `json:"type"`
	URL  string `json:"url"`
}

type dashScopeParameters struct {
	Duration   int    `json:"duration"`
	Resolution string `json:"resolution,omitempty"`
	Ratio      string `json:"ratio,omitempty"`
	Audio      *bool  `json:"audio,omitempty"`
	Watermark  *bool  `json:"watermark,omitempty"`
	Seed       *int   `json:"seed,omitempty"`
}

// media is one frame or reference; role is first_frame, last_frame or reference_<kind>.
type media struct {
	kind string
	role string
	url  string
}

func isDashScopeModel(modelName string) bool {
	return strings.HasPrefix(modelName, "happywan") || strings.HasPrefix(modelName, "wan")
}

func isKlingModel(modelName string) bool { return strings.HasPrefix(modelName, "kling-") }

func (a *TaskAdaptor) Init(info *relaycommon.RelayInfo) {
	a.baseURL = haryaiimage.NormalizeRoot(info.ChannelBaseUrl)
	a.apiKey = info.ApiKey
}

func (a *TaskAdaptor) ValidateRequestAndSetAction(c *gin.Context, info *relaycommon.RelayInfo) *dto.TaskError {
	if taskErr := relaycommon.ValidateBasicTaskRequest(c, info, constant.TaskActionGenerate); taskErr != nil {
		return taskErr
	}
	if _, err := a.buildPayload(c, info); err != nil {
		return service.TaskErrorWrapperLocal(err, "invalid_request", http.StatusBadRequest)
	}
	return nil
}

func (a *TaskAdaptor) BuildRequestURL(info *relaycommon.RelayInfo) (string, error) {
	if isDashScopeModel(info.UpstreamModelName) {
		return a.baseURL + dashScopeSubmitPath, nil
	}
	return a.baseURL + arkTasksPath, nil
}

func (a *TaskAdaptor) BuildRequestHeader(_ *gin.Context, req *http.Request, info *relaycommon.RelayInfo) error {
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+a.apiKey)
	if isDashScopeModel(info.UpstreamModelName) {
		req.Header.Set("X-DashScope-Async", "enable")
	}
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

// DoRequest reports every outcome in which the paid task may already exist (a lost
// connection, a timeout, a 5xx) as 504, the status the relay never retries. 503 means the
// model isn't available and nothing was accepted, so it stays retryable.
func (a *TaskAdaptor) DoRequest(c *gin.Context, info *relaycommon.RelayInfo, requestBody io.Reader) (*http.Response, error) {
	resp, err := channel.DoTaskApiRequest(a, c, info, requestBody)
	if err != nil {
		message := "haryai: the task may have been accepted, check before submitting again: " + err.Error()
		return &http.Response{
			StatusCode: http.StatusGatewayTimeout,
			Header:     make(http.Header),
			Body:       io.NopCloser(strings.NewReader(message)),
		}, nil
	}
	if resp.StatusCode >= http.StatusInternalServerError && resp.StatusCode != http.StatusServiceUnavailable {
		resp.StatusCode = http.StatusGatewayTimeout
	}
	return resp, nil
}

// DoResponse handles a successful submit. A reply that can't be read is a 504 for the same
// reason as in DoRequest.
func (a *TaskAdaptor) DoResponse(c *gin.Context, resp *http.Response, info *relaycommon.RelayInfo) (string, []byte, *dto.TaskError) {
	parse, prefix := a.ark.DoResponse, ""
	if isDashScopeModel(info.UpstreamModelName) {
		parse, prefix = a.dashScope.DoResponse, dashScopeTaskPrefix
	}
	taskID, taskData, taskErr := parse(c, resp, info)
	if taskErr != nil {
		taskErr.StatusCode = http.StatusGatewayTimeout
		return "", nil, taskErr
	}
	return prefix + taskID, taskData, nil
}

func (a *TaskAdaptor) FetchTask(baseURL, key string, body map[string]any, proxy string) (*http.Response, error) {
	taskID, _ := body["task_id"].(string)
	if taskID == "" {
		return nil, errors.New("haryai: task_id is required")
	}
	if id, ok := strings.CutPrefix(taskID, dashScopeTaskPrefix); ok {
		return a.dashScope.FetchTask(haryaiimage.NormalizeRoot(baseURL), key, map[string]any{"task_id": id}, proxy)
	}
	return a.ark.FetchTask(haryaiimage.NormalizeRoot(baseURL), key, body, proxy)
}

func (a *TaskAdaptor) ParseTaskResult(respBody []byte) (*relaycommon.TaskInfo, error) {
	if isDashScopeReply(respBody) {
		return a.dashScope.ParseTaskResult(respBody)
	}
	return a.ark.ParseTaskResult(respBody)
}

func (a *TaskAdaptor) ConvertToOpenAIVideo(originTask *model.Task) ([]byte, error) {
	if isDashScopeReply(originTask.Data) {
		return a.dashScope.ConvertToOpenAIVideo(originTask)
	}
	return a.ark.ConvertToOpenAIVideo(originTask)
}

func (a *TaskAdaptor) GetModelList() []string { return ModelList }

func (a *TaskAdaptor) GetChannelName() string { return haryaiimage.ChannelName }

func isDashScopeReply(body []byte) bool {
	var reply struct {
		Output *struct{} `json:"output"`
	}
	return common.Unmarshal(body, &reply) == nil && reply.Output != nil
}

func (a *TaskAdaptor) buildPayload(c *gin.Context, info *relaycommon.RelayInfo) (any, error) {
	req, err := relaycommon.GetTaskRequest(c)
	if err != nil {
		return nil, err
	}
	modelName := info.UpstreamModelName
	if modelName == "" {
		modelName = req.Model
	}
	return buildSubmitPayload(modelName, req)
}

func buildSubmitPayload(modelName string, req relaycommon.TaskSubmitReq) (any, error) {
	resolution, duration := taskcommon.ResolveTaskVideoSpec(&req)
	if duration <= 0 {
		// Without it the gateway holds the price of the model's longest clip.
		return nil, fmt.Errorf("haryai %s: duration is required, in whole seconds", modelName)
	}
	ratio := strings.TrimSpace(req.AspectRatio)
	if size := strings.TrimSpace(req.Size); size != "" {
		switch {
		case ratio == "" && strings.Contains(size, ":"):
			ratio = size
		case ratio == "" || resolution == "":
			return nil, fmt.Errorf("haryai %s: size %q is not supported, send resolution and aspect_ratio", modelName, size)
		}
	}
	items, err := collectMedia(modelName, req)
	if err != nil {
		return nil, err
	}
	audio := metadataBool(req.Metadata, "generate_audio", "audio")
	watermark := metadataBool(req.Metadata, "watermark")

	if isDashScopeModel(modelName) {
		payload := dashScopePayload{
			Model: modelName,
			Input: dashScopeInput{Prompt: req.Prompt},
			Parameters: dashScopeParameters{
				Duration:   duration,
				Resolution: strings.ToUpper(resolution),
				Ratio:      ratio,
				Audio:      audio,
				Watermark:  watermark,
				Seed:       req.Seed,
			},
		}
		for _, item := range items {
			payload.Input.Media = append(payload.Input.Media, dashScopeMedia{Type: item.role, URL: item.url})
		}
		return payload, nil
	}

	payload := arkPayload{
		Model:         modelName,
		Content:       []doubao.ContentItem{{Type: "text", Text: req.Prompt}},
		Duration:      duration,
		Resolution:    strings.ToLower(resolution),
		Ratio:         ratio,
		GenerateAudio: audio,
		Watermark:     watermark,
		Seed:          req.Seed,
	}
	for _, item := range items {
		content := doubao.ContentItem{Type: item.kind + "_url", Role: item.role}
		switch item.kind {
		case "image":
			content.ImageURL = &doubao.MediaURL{URL: item.url}
		case "video":
			content.VideoURL = &doubao.MediaURL{URL: item.url}
		case "audio":
			content.AudioURL = &doubao.MediaURL{URL: item.url}
		}
		payload.Content = append(payload.Content, content)
	}
	return payload, nil
}

// collectMedia gathers frames and references from the request fields and from
// metadata.content, where the canvas puts Seedance media with their roles.
func collectMedia(modelName string, req relaycommon.TaskSubmitReq) ([]media, error) {
	var items []media
	add := func(kind, role, url string) {
		url = strings.TrimSpace(url)
		if url == "" {
			return
		}
		if role == "" {
			role = "reference_" + kind
		}
		for _, item := range items {
			// A frame repeated in the reference list stays the frame it is.
			if item.kind == kind && item.url == url && role == "reference_"+kind {
				return
			}
		}
		items = append(items, media{kind: kind, role: role, url: url})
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
		url, _ := target["url"].(string)
		if !isMedia || url == "" {
			return nil, fmt.Errorf("haryai %s: unsupported metadata.content item of type %q", modelName, itemType)
		}
		role, _ := item["role"].(string)
		add(kind, role, url)
	}
	for _, url := range append([]string{req.Image, req.InputReference}, append(req.Images, req.ReferenceImages...)...) {
		add("image", "", url)
	}
	for _, url := range req.ReferenceVideos {
		add("video", "", url)
	}
	for _, video := range req.VideoReferences {
		add("video", "", video.URL)
	}
	if url, ok := req.Metadata["video_url"].(string); ok {
		add("video", "", url)
	}
	for _, url := range append(req.ReferenceAudios, req.Audios...) {
		add("audio", "", url)
	}

	if isKlingModel(modelName) {
		// Kling reads images as frames only; a single one without a role is the first frame.
		if len(items) == 1 && items[0].role == "reference_image" {
			items[0].role = "first_frame"
		}
		for _, item := range items {
			if strings.HasPrefix(item.role, "reference_") {
				return nil, fmt.Errorf("haryai %s: takes a first and a last frame only, not %s", modelName, item.role)
			}
		}
	}
	return items, nil
}

func metadataBool(metadata map[string]any, keys ...string) *bool {
	for _, key := range keys {
		if value, ok := metadata[key].(bool); ok {
			return &value
		}
	}
	return nil
}
