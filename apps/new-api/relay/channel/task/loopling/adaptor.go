package loopling

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	taskcommon "github.com/QuantumNous/new-api/relay/channel/task/taskcommon"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const (
	ChannelName     = "loopling"
	apiRoot         = "https://loopling.ai"
	generationsPath = "/v1/video/generations"
	filesPath       = "/v1/files"
	requestTimeout  = 5 * time.Minute
	maxMessageRunes = 500
)

// ModelList holds the video models listed by GET https://loopling.ai/v1/models.
var ModelList = []string{
	"pixverse-v7",
	"omni-1.2-flash",
	"seedance-2.6",
	"seedance-2.6-flash",
	"kling-4.5",
	"kling-4.0",
	"seedance-2.0-mini",
	"happywan",
	"magi-2.5",
	"magi-2",
	"seedance-2.5-flash",
	"seedance-2.5",
	"seedance-2.0",
	"seedance-2.0-fast",
}

// referenceOnlyModels take images as references, never as a first frame.
var referenceOnlyModels = map[string]bool{"magi-2": true, "magi-2.5": true}

// repeatDelays spaces the repeats of a submit whose outcome is unclear.
var repeatDelays = []time.Duration{time.Second, 3 * time.Second}

// uploadLock keeps uploads one at a time: loopling limits how many a key may have in flight.
var uploadLock sync.Mutex

type TaskAdaptor struct {
	taskcommon.BaseBilling
	apiKey         string
	baseURL        string
	proxy          string
	idempotencyKey string
}

type submitPayload struct {
	Model              string         `json:"model"`
	Prompt             string         `json:"prompt"`
	Resolution         string         `json:"resolution,omitempty"`
	AspectRatio        string         `json:"aspect_ratio,omitempty"`
	Duration           int            `json:"duration,omitempty"`
	GenerateAudio      *bool          `json:"generate_audio,omitempty"`
	Seed               *int           `json:"seed,omitempty"`
	FirstFrameURL      string         `json:"first_frame_url,omitempty"`
	LastFrameURL       string         `json:"last_frame_url,omitempty"`
	ReferenceImageURLs []string       `json:"reference_image_urls,omitempty"`
	ReferenceVideoURLs []string       `json:"reference_video_urls,omitempty"`
	ReferenceAudioURLs []string       `json:"reference_audio_urls,omitempty"`
	Metadata           clientMetadata `json:"metadata"`
}

type clientMetadata struct {
	Client string `json:"client"`
}

// apiResponse covers a generation, an uploaded file and the error envelope.
type apiResponse struct {
	ID       string    `json:"id"`
	Status   string    `json:"status"`
	Progress float64   `json:"progress"`
	Video    *video    `json:"video"`
	Error    *apiError `json:"error"`
}

type video struct {
	URL string `json:"url"`
}

type apiError struct {
	Type    string `json:"type"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// contentItem is one entry of the metadata.content array hono-api sends for Seedance models.
type contentItem struct {
	Type     string    `json:"type"`
	Role     string    `json:"role"`
	ImageURL *mediaURL `json:"image_url"`
	VideoURL *mediaURL `json:"video_url"`
	AudioURL *mediaURL `json:"audio_url"`
}

type mediaURL struct {
	URL string `json:"url"`
}

type requestMetadata struct {
	GenerateAudio *bool         `json:"generate_audio"`
	Content       []contentItem `json:"content"`
}

func (a *TaskAdaptor) Init(info *relaycommon.RelayInfo) {
	a.baseURL = info.ChannelBaseUrl
	a.apiKey = info.ApiKey
	a.proxy = info.ChannelSetting.Proxy
}

func (a *TaskAdaptor) ValidateRequestAndSetAction(c *gin.Context, info *relaycommon.RelayInfo) *dto.TaskError {
	if err := checkBaseURL(a.baseURL); err != nil {
		return service.TaskErrorWrapperLocal(err, "invalid_base_url", http.StatusBadRequest)
	}
	if taskErr := relaycommon.ValidateBasicTaskRequest(c, info, constant.TaskActionGenerate); taskErr != nil {
		return taskErr
	}
	if _, err := buildPayloadFromContext(c, info); err != nil {
		return service.TaskErrorWrapperLocal(err, "invalid_request", http.StatusBadRequest)
	}
	return nil
}

func (a *TaskAdaptor) BuildRequestURL(_ *relaycommon.RelayInfo) (string, error) {
	return apiRoot + generationsPath, nil
}

func (a *TaskAdaptor) BuildRequestHeader(_ *gin.Context, req *http.Request, _ *relaycommon.RelayInfo) error {
	req.Header.Set("Authorization", "Bearer "+a.apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Idempotency-Key", a.idempotencyKey)
	return nil
}

func (a *TaskAdaptor) BuildRequestBody(c *gin.Context, info *relaycommon.RelayInfo) (io.Reader, error) {
	payload, err := buildPayloadFromContext(c, info)
	if err != nil {
		return nil, err
	}
	if err := a.uploadInlineMedia(payload); err != nil {
		return nil, err
	}
	data, err := common.Marshal(payload)
	if err != nil {
		return nil, err
	}
	return bytes.NewReader(data), nil
}

// DoRequest submits the clip under one Idempotency-Key. A refusal from loopling is final and free of
// charge. When the answer does not say whether the clip was taken (lost connection, 409, 500, or a
// page that is not loopling's), the same body is repeated under the same key, which never starts a
// second clip. If it stays unclear the answer is 504, which the gateway does not retry on another
// channel, where the clip could be paid for twice.
func (a *TaskAdaptor) DoRequest(c *gin.Context, info *relaycommon.RelayInfo, requestBody io.Reader) (*http.Response, error) {
	body, err := io.ReadAll(requestBody)
	if err != nil {
		return nil, err
	}
	client, err := service.GetHttpClientWithProxy(a.proxy)
	if err != nil {
		return nil, fmt.Errorf("new proxy http client failed: %w", err)
	}
	a.idempotencyKey = common.GetUUID()
	for attempt := 0; ; attempt++ {
		req, err := http.NewRequest(http.MethodPost, apiRoot+generationsPath, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		if err := a.BuildRequestHeader(c, req, info); err != nil {
			return nil, err
		}
		status, answer, err := send(client, req)
		if attempt == 0 && isDialError(err) {
			return nil, err // nothing was sent
		}
		reason := "connection lost"
		if err == nil {
			parsed := parseResponse(answer)
			if status/100 == 2 && parsed.ID != "" {
				return newResponse(http.StatusOK, string(answer)), nil // the gateway takes 200, loopling answers 202
			}
			message := parsed.errorMessage()
			refused := status >= http.StatusBadRequest && message != "" &&
				status != http.StatusConflict && status != http.StatusInternalServerError
			if attempt == 0 && refused {
				return newResponse(status, "loopling: "+message), nil
			}
			reason = strings.TrimSpace(fmt.Sprintf("HTTP %d %s", status, message))
		}
		if attempt == len(repeatDelays) {
			return newResponse(http.StatusGatewayTimeout, fmt.Sprintf(
				"loopling did not confirm this clip (%s). It may have been accepted and charged: check your loopling account before sending it again. Idempotency-Key: %s",
				reason, a.idempotencyKey)), nil
		}
		time.Sleep(repeatDelays[attempt])
	}
}

// send performs one request and reads the whole answer.
func send(client *http.Client, req *http.Request) (int, []byte, error) {
	ctx, cancel := context.WithTimeout(req.Context(), requestTimeout)
	defer cancel()
	resp, err := client.Do(req.WithContext(ctx))
	if err != nil {
		return 0, nil, err
	}
	defer resp.Body.Close()
	answer, err := io.ReadAll(resp.Body)
	return resp.StatusCode, answer, err
}

func (a *TaskAdaptor) DoResponse(c *gin.Context, resp *http.Response, info *relaycommon.RelayInfo) (string, []byte, *dto.TaskError) {
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", nil, service.TaskErrorWrapper(err, "read_response_body_failed", http.StatusInternalServerError)
	}
	_ = resp.Body.Close()

	result := dto.NewOpenAIVideo()
	result.ID = info.PublicTaskID
	result.TaskID = info.PublicTaskID
	result.CreatedAt = time.Now().Unix()
	result.Model = info.OriginModelName
	c.JSON(http.StatusOK, result)
	return parseResponse(body).ID, body, nil
}

func (a *TaskAdaptor) FetchTask(baseURL, key string, body map[string]any, proxy string) (*http.Response, error) {
	if err := checkBaseURL(baseURL); err != nil {
		return nil, err
	}
	taskID, ok := body["task_id"].(string)
	if !ok || taskID == "" {
		return nil, errors.New("invalid task_id")
	}
	req, err := http.NewRequest(http.MethodGet, apiRoot+generationsPath+"/"+url.PathEscape(taskID), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Accept", "application/json")
	client, err := service.GetHttpClientWithProxy(proxy)
	if err != nil {
		return nil, fmt.Errorf("new proxy http client failed: %w", err)
	}
	return client.Do(req)
}

// ParseTaskResult ends a task only on a final status of the clip itself. Anything else, an error
// envelope included, is returned as an error, which leaves the task to the next poll.
func (a *TaskAdaptor) ParseTaskResult(respBody []byte) (*relaycommon.TaskInfo, error) {
	response := parseResponse(respBody)
	info := &relaycommon.TaskInfo{TaskID: response.ID}
	switch response.Status {
	case "queued":
		info.Status = model.TaskStatusQueued
	case "running":
		info.Status = model.TaskStatusInProgress
		if response.Progress > 0 {
			// The gateway stops polling a task that shows 100%.
			info.Progress = fmt.Sprintf("%d%%", int(min(response.Progress, 99)))
		}
	case "succeeded":
		if response.Video == nil || response.Video.URL == "" {
			return nil, fmt.Errorf("loopling clip %s succeeded without a video URL", response.ID)
		}
		info.Status = model.TaskStatusSuccess
		info.Url = response.Video.URL
	case "failed", "cancelled":
		info.Status = model.TaskStatusFailure
		info.Reason = response.errorMessage()
		if info.Reason == "" {
			info.Reason = "loopling clip " + response.Status
		}
	default:
		return nil, fmt.Errorf("loopling answered without a clip status: %s", response.errorMessage())
	}
	return info, nil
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
	switch task.Status {
	case model.TaskStatusSuccess:
		result.SetMetadata("url", task.GetResultURL())
	case model.TaskStatusFailure:
		result.Error = &dto.OpenAIVideoError{Message: task.FailReason}
		if response := parseResponse(task.Data); response.Error != nil {
			result.Error.Code = response.Error.Code
		}
	}
	return common.Marshal(result)
}

func (a *TaskAdaptor) GetModelList() []string { return ModelList }

func (a *TaskAdaptor) GetChannelName() string { return ChannelName }

func buildPayloadFromContext(c *gin.Context, info *relaycommon.RelayInfo) (*submitPayload, error) {
	req, err := relaycommon.GetTaskRequest(c)
	if err != nil {
		return nil, err
	}
	modelName := info.UpstreamModelName
	if modelName == "" {
		modelName = req.Model
	}
	return buildPayload(modelName, req)
}

// buildPayload maps a gateway request to loopling's. What each model takes (lengths, resolutions,
// ratios, reference counts) is left to loopling, which refuses a request it cannot run at no charge.
func buildPayload(modelName string, req relaycommon.TaskSubmitReq) (*submitPayload, error) {
	if req.N != nil && *req.N != 1 {
		return nil, errors.New("loopling makes one clip per request: n must be 1")
	}
	var metadata requestMetadata
	if err := taskcommon.UnmarshalMetadata(req.Metadata, &metadata); err != nil {
		return nil, err
	}
	resolution, duration := taskcommon.ResolveTaskVideoSpec(&req)
	aspectRatio := strings.TrimSpace(req.AspectRatio)
	if size := strings.TrimSpace(req.Size); size != "" {
		if !strings.Contains(size, ":") {
			if resolution == "" || aspectRatio == "" {
				return nil, fmt.Errorf("loopling takes resolution and aspect_ratio, not size %q", size)
			}
		} else if aspectRatio == "" {
			aspectRatio = size
		}
	}
	payload := &submitPayload{
		Model:              modelName,
		Prompt:             req.Prompt,
		Resolution:         strings.ToLower(resolution),
		AspectRatio:        aspectRatio,
		Duration:           duration,
		GenerateAudio:      metadata.GenerateAudio,
		Seed:               req.Seed,
		FirstFrameURL:      strings.TrimSpace(req.StartFrame),
		LastFrameURL:       strings.TrimSpace(req.EndFrame),
		ReferenceImageURLs: slices.Clone(req.ReferenceImages),
		ReferenceVideoURLs: slices.Clone(req.ReferenceVideos),
		ReferenceAudioURLs: slices.Concat(req.ReferenceAudios, req.Audios),
		Metadata:           clientMetadata{Client: "tapcanvas"},
	}
	for _, reference := range req.VideoReferences {
		if !slices.Contains(payload.ReferenceVideoURLs, reference.URL) {
			payload.ReferenceVideoURLs = append(payload.ReferenceVideoURLs, reference.URL)
		}
	}

	// The gateway folds every image field into req.Images; those not named as references have no role yet.
	var images []string
	for _, image := range req.Images {
		if !slices.Contains(req.ReferenceImages, image) {
			images = append(images, image)
		}
	}
	for _, item := range metadata.Content {
		switch {
		case item.ImageURL != nil && item.Role == "first_frame":
			payload.FirstFrameURL = item.ImageURL.URL
		case item.ImageURL != nil && item.Role == "last_frame":
			payload.LastFrameURL = item.ImageURL.URL
		case item.ImageURL != nil && item.Role == "reference_image":
			payload.ReferenceImageURLs = append(payload.ReferenceImageURLs, item.ImageURL.URL)
		case item.ImageURL != nil:
			images = append(images, item.ImageURL.URL)
		case item.VideoURL != nil:
			payload.ReferenceVideoURLs = append(payload.ReferenceVideoURLs, item.VideoURL.URL)
		case item.AudioURL != nil:
			payload.ReferenceAudioURLs = append(payload.ReferenceAudioURLs, item.AudioURL.URL)
		}
	}
	// One image on its own is image-to-video; beside other media, or on a model without frames, it is a reference.
	alone := len(images) == 1 && payload.FirstFrameURL == "" && payload.LastFrameURL == "" &&
		len(payload.ReferenceImageURLs)+len(payload.ReferenceVideoURLs)+len(payload.ReferenceAudioURLs) == 0
	if alone && !referenceOnlyModels[modelName] {
		payload.FirstFrameURL = images[0]
	} else {
		payload.ReferenceImageURLs = append(payload.ReferenceImageURLs, images...)
	}

	for _, field := range payload.mediaFields() {
		if !isReadableMedia(*field) {
			return nil, fmt.Errorf("loopling cannot read %.80q: send a public http or https URL", *field)
		}
	}
	return payload, nil
}

func (p *submitPayload) mediaFields() []*string {
	var fields []*string
	for _, frame := range []*string{&p.FirstFrameURL, &p.LastFrameURL} {
		if *frame != "" {
			fields = append(fields, frame)
		}
	}
	for _, list := range [][]string{p.ReferenceImageURLs, p.ReferenceVideoURLs, p.ReferenceAudioURLs} {
		for i := range list {
			fields = append(fields, &list[i])
		}
	}
	return fields
}

func isReadableMedia(value string) bool {
	for _, prefix := range []string{"https://", "http://", "data:", "file_"} {
		if strings.HasPrefix(value, prefix) {
			return true
		}
	}
	return false
}

// uploadInlineMedia replaces data URLs, which loopling does not take, with the ids of uploaded files.
func (a *TaskAdaptor) uploadInlineMedia(payload *submitPayload) error {
	for _, field := range payload.mediaFields() {
		if !strings.HasPrefix(*field, "data:") {
			continue
		}
		fileID, err := a.uploadFile(*field)
		if err != nil {
			return fmt.Errorf("loopling file upload failed: %w", err)
		}
		*field = fileID
	}
	return nil
}

func (a *TaskAdaptor) uploadFile(dataURL string) (string, error) {
	_, encoded, found := strings.Cut(dataURL, ";base64,")
	if !found {
		return "", errors.New("data URL is not base64")
	}
	content, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", err
	}
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	part, err := form.CreateFormFile("file", "reference")
	if err != nil {
		return "", err
	}
	if _, err := part.Write(content); err != nil {
		return "", err
	}
	if err := form.Close(); err != nil {
		return "", err
	}

	req, err := http.NewRequest(http.MethodPost, apiRoot+filesPath, &body)
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+a.apiKey)
	req.Header.Set("Content-Type", form.FormDataContentType())

	client, err := service.GetHttpClientWithProxy(a.proxy)
	if err != nil {
		return "", fmt.Errorf("new proxy http client failed: %w", err)
	}

	uploadLock.Lock()
	defer uploadLock.Unlock()
	status, answer, err := send(client, req)
	if err != nil {
		return "", err
	}
	parsed := parseResponse(answer)
	if status/100 != 2 || parsed.ID == "" {
		return "", fmt.Errorf("HTTP %d %s", status, parsed.errorMessage())
	}
	return parsed.ID, nil
}

// checkBaseURL refuses any other host, so a loopling key is never sent elsewhere.
func checkBaseURL(baseURL string) error {
	root := strings.TrimSuffix(strings.TrimRight(strings.TrimSpace(baseURL), "/"), "/v1")
	if root != "" && root != apiRoot {
		return errors.New("a loopling channel only calls " + apiRoot + ": leave its base URL empty")
	}
	return nil
}

func isDialError(err error) bool {
	var opErr *net.OpError
	return errors.As(err, &opErr) && opErr.Op == "dial"
}

func newResponse(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(body))}
}

// parseResponse returns an empty value for a body that is not loopling's JSON.
func parseResponse(body []byte) apiResponse {
	var response apiResponse
	if err := common.Unmarshal(body, &response); err != nil {
		return apiResponse{}
	}
	return response
}

func (r apiResponse) errorMessage() string {
	if r.Error == nil {
		return ""
	}
	message := []rune(strings.TrimSpace(r.Error.Message))
	if len(message) > maxMessageRunes {
		message = message[:maxMessageRunes]
	}
	return string(message)
}
