package loopling

import (
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

const (
	queuedBody = `{"id":"vgen_1","object":"video.generation","status":"queued","model":"seedance-2.5","created_at":"2026-12-23T08:00:00Z","deadline_at":"2026-12-23T09:00:00Z","seed":7,"ink_reserved":33,"usd_payg_reserved":0.33}`
	doneBody   = `{"id":"vgen_1","object":"video.generation","status":"succeeded","model":"seedance-2.5","video":{"url":"https://storage.example.com/clip.mp4?sig=1","expires_at":"2026-12-30T08:02:00Z","duration_seconds":5},"ink_charged":33,"usd_payg_charged":0.33}`
	failedBody = `{"id":"vgen_1","object":"video.generation","status":"failed","ink_charged":0,"usd_payg_charged":0,"error":{"code":"content_rejected","message":"The content check rejected the prompt.","param":"prompt","retryable":false}}`
	busyBody   = `{"error":{"type":"rate_limit_error","code":"concurrency_limit","message":"20 generations are already running","request_id":"req_1"}}`
	oopsBody   = `{"error":{"type":"server_error","code":"internal_error","message":"Something failed on our side","request_id":"req_1"}}`
	pageBody   = `<html><body>502 Bad Gateway</body></html>`
)

type reply struct {
	status int
	body   string
	err    error
}

type sentRequest struct {
	method, url, body string
	header            http.Header
}

// fakeAPI answers in place of the network, so requests keep their real URL and headers.
type fakeAPI struct {
	replies []reply
	sent    []sentRequest
}

func (f *fakeAPI) RoundTrip(req *http.Request) (*http.Response, error) {
	sent := sentRequest{method: req.Method, url: req.URL.String(), header: req.Header.Clone()}
	if req.Body != nil {
		body, err := io.ReadAll(req.Body)
		if err != nil {
			return nil, err
		}
		sent.body = string(body)
	}
	f.sent = append(f.sent, sent)
	if len(f.replies) == 0 {
		return nil, errors.New("unexpected request")
	}
	next := f.replies[0]
	f.replies = f.replies[1:]
	if next.err != nil {
		return nil, next.err
	}
	return newResponse(next.status, next.body), nil
}

func useFakeAPI(t *testing.T, replies ...reply) *fakeAPI {
	t.Helper()
	service.InitHttpClient()
	api := &fakeAPI{replies: replies}
	service.GetHttpClient().Transport = api
	delays := repeatDelays
	repeatDelays = []time.Duration{0, 0}
	t.Cleanup(func() {
		service.InitHttpClient()
		repeatDelays = delays
	})
	return api
}

// submit runs one attempt the way RelayTaskSubmit does.
func submit(t *testing.T, baseURL, body string) (taskID string, status int, answer string, taskErr *dto.TaskError) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	info := &relaycommon.RelayInfo{
		OriginModelName: "public-model",
		ChannelMeta:     &relaycommon.ChannelMeta{ChannelBaseUrl: baseURL, ApiKey: "lpl_test"},
		TaskRelayInfo:   &relaycommon.TaskRelayInfo{PublicTaskID: "task_public"},
	}
	adaptor := &TaskAdaptor{}
	adaptor.Init(info)
	if taskErr := adaptor.ValidateRequestAndSetAction(c, info); taskErr != nil {
		return "", taskErr.StatusCode, "", taskErr
	}
	requestBody, err := adaptor.BuildRequestBody(c, info)
	require.NoError(t, err)
	resp, err := adaptor.DoRequest(c, info, requestBody)
	require.NoError(t, err)
	if resp.StatusCode != http.StatusOK {
		text, err := io.ReadAll(resp.Body)
		require.NoError(t, err)
		return "", resp.StatusCode, string(text), nil
	}
	taskID, _, taskErr = adaptor.DoResponse(c, resp, info)
	require.Nil(t, taskErr)
	return taskID, recorder.Code, recorder.Body.String(), nil
}

const textRequest = `{"model":"seedance-2.5","prompt":"A quiet lake","resolution":"480p","aspect_ratio":"16:9","duration":5,"seed":0,"n":1,"metadata":{"vendor":"x","generate_audio":false}}`

func TestSubmitTextToVideo(t *testing.T) {
	api := useFakeAPI(t, reply{status: http.StatusAccepted, body: queuedBody})

	taskID, status, answer, taskErr := submit(t, "https://loopling.ai/v1/", textRequest)

	require.Nil(t, taskErr)
	require.Equal(t, http.StatusOK, status)
	require.Equal(t, "vgen_1", taskID)
	require.Contains(t, answer, `"task_public"`)
	require.NotContains(t, answer, "vgen_1")
	require.Len(t, api.sent, 1)
	require.Equal(t, "https://loopling.ai/v1/video/generations", api.sent[0].url)
	require.Equal(t, "Bearer lpl_test", api.sent[0].header.Get("Authorization"))
	require.NotEmpty(t, api.sent[0].header.Get("Idempotency-Key"))
	require.JSONEq(t, `{"model":"seedance-2.5","prompt":"A quiet lake","resolution":"480p","aspect_ratio":"16:9","duration":5,"seed":0,"generate_audio":false,"metadata":{"client":"tapcanvas"}}`, api.sent[0].body)
}

func TestSubmitUploadsInlineImage(t *testing.T) {
	api := useFakeAPI(t,
		reply{status: http.StatusCreated, body: `{"id":"file_0123456789abcdef0123456789abcdef","object":"file","kind":"image"}`},
		reply{status: http.StatusAccepted, body: queuedBody})

	taskID, _, _, _ := submit(t, "", `{"model":"seedance-2.5","prompt":"p","input_reference":"data:image/png;base64,aGVsbG8="}`)

	require.Equal(t, "vgen_1", taskID)
	require.Len(t, api.sent, 2)
	require.Equal(t, "https://loopling.ai/v1/files", api.sent[0].url)
	require.Contains(t, api.sent[0].body, `name="file"`)
	require.Contains(t, api.sent[0].body, "hello")
	require.Contains(t, api.sent[1].body, `"first_frame_url":"file_0123456789abcdef0123456789abcdef"`)
}

func TestSubmitRefusesBeforeSending(t *testing.T) {
	for name, tc := range map[string]struct{ baseURL, body, want string }{
		"another host":      {"https://loopling.ai.example.com", textRequest, "leave its base URL empty"},
		"plain http":        {"http://loopling.ai", textRequest, "leave its base URL empty"},
		"vendor asset link": {"", `{"model":"seedance-2.5","prompt":"p","images":["asset://a-1"]}`, `cannot read "asset://a-1"`},
		"several clips":     {"", `{"model":"seedance-2.5","prompt":"p","n":2}`, "n must be 1"},
		"pixel size":        {"", `{"model":"seedance-2.5","prompt":"p","size":"1280x720"}`, `not size "1280x720"`},
	} {
		t.Run(name, func(t *testing.T) {
			api := useFakeAPI(t)
			_, _, _, taskErr := submit(t, tc.baseURL, tc.body)
			require.NotNil(t, taskErr)
			require.True(t, taskErr.LocalError)
			require.Contains(t, taskErr.Message, tc.want)
			require.Empty(t, api.sent)
		})
	}
}

func TestRefusalIsFinal(t *testing.T) {
	api := useFakeAPI(t, reply{status: http.StatusTooManyRequests, body: busyBody}, reply{status: http.StatusAccepted, body: queuedBody})

	taskID, status, answer, _ := submit(t, "", textRequest)
	require.Empty(t, taskID)
	require.Equal(t, http.StatusTooManyRequests, status)
	require.Equal(t, "loopling: 20 generations are already running", answer)
	require.Len(t, api.sent, 1)

	_, _, _, _ = submit(t, "", textRequest)
	require.NotEqual(t, api.sent[0].header.Get("Idempotency-Key"), api.sent[1].header.Get("Idempotency-Key"))
}

func TestUnclearSubmitRepeatsUnderTheSameKey(t *testing.T) {
	for name, unclear := range map[string]reply{
		"lost connection": {err: io.ErrUnexpectedEOF},
		"server error":    {status: http.StatusInternalServerError, body: oopsBody},
		"conflict":        {status: http.StatusConflict, body: `{"error":{"type":"invalid_request_error","code":"idempotency_conflict","message":"still being read"}}`},
		"gateway page":    {status: http.StatusBadGateway, body: pageBody},
		"cut answer":      {status: http.StatusAccepted, body: `{"id":"vgen_`},
	} {
		t.Run(name, func(t *testing.T) {
			api := useFakeAPI(t, unclear, reply{status: http.StatusAccepted, body: queuedBody})
			taskID, _, _, _ := submit(t, "", textRequest)
			require.Equal(t, "vgen_1", taskID)
			require.Len(t, api.sent, 2)
			require.Equal(t, api.sent[0].body, api.sent[1].body)
			require.Equal(t, api.sent[0].header.Get("Idempotency-Key"), api.sent[1].header.Get("Idempotency-Key"))
		})
	}
}

func TestSubmitThatStaysUnclearIsNotSentElsewhere(t *testing.T) {
	// A refusal of the repeat says nothing about the first send.
	api := useFakeAPI(t, reply{err: io.ErrUnexpectedEOF}, reply{status: http.StatusTooManyRequests, body: busyBody}, reply{status: http.StatusBadGateway, body: pageBody})

	_, status, answer, _ := submit(t, "", textRequest)

	require.Equal(t, http.StatusGatewayTimeout, status)
	require.Contains(t, answer, "may have been accepted and charged")
	require.Contains(t, answer, api.sent[0].header.Get("Idempotency-Key"))
	require.Len(t, api.sent, 3)
}

func TestUnreachableHostIsLeftToTheGateway(t *testing.T) {
	api := useFakeAPI(t, reply{err: &net.OpError{Op: "dial", Err: errors.New("no route to host")}})
	adaptor := &TaskAdaptor{}
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", strings.NewReader(textRequest))

	_, err := adaptor.DoRequest(c, &relaycommon.RelayInfo{ChannelMeta: &relaycommon.ChannelMeta{}}, strings.NewReader(textRequest))

	require.Error(t, err)
	require.Len(t, api.sent, 1)
}

func TestBuildPayloadPlacesMedia(t *testing.T) {
	const a, b, clip, voice = "https://example.com/a.png", "https://example.com/b.png", "https://example.com/c.mp4", "https://example.com/v.mp3"
	content := func(items ...map[string]any) map[string]any {
		list := make([]any, len(items))
		for i, item := range items {
			list[i] = item
		}
		return map[string]any{"content": list}
	}
	image := func(url, role string) map[string]any {
		return map[string]any{"type": "image_url", "image_url": map[string]any{"url": url}, "role": role}
	}
	for name, tc := range map[string]struct {
		model string
		req   relaycommon.TaskSubmitReq
		want  submitPayload
	}{
		"one image is the first frame":          {"happywan", relaycommon.TaskSubmitReq{Images: []string{a}}, submitPayload{FirstFrameURL: a}},
		"one image where frames do not exist":   {"magi-2.5", relaycommon.TaskSubmitReq{Images: []string{a}}, submitPayload{ReferenceImageURLs: []string{a}}},
		"several images are references":         {"happywan", relaycommon.TaskSubmitReq{Images: []string{a, b}}, submitPayload{ReferenceImageURLs: []string{a, b}}},
		"one image named as a reference":        {"happywan", relaycommon.TaskSubmitReq{Images: []string{a}, ReferenceImages: []string{a}}, submitPayload{ReferenceImageURLs: []string{a}}},
		"a clip named twice is sent once":       {"happywan", relaycommon.TaskSubmitReq{ReferenceVideos: []string{clip}, VideoReferences: []relaycommon.TaskVideoReference{{URL: clip}}}, submitPayload{ReferenceVideoURLs: []string{clip}}},
		"start and end frame":                   {"happywan", relaycommon.TaskSubmitReq{StartFrame: a, EndFrame: b}, submitPayload{FirstFrameURL: a, LastFrameURL: b}},
		"content frames":                        {"seedance-2.5", relaycommon.TaskSubmitReq{Metadata: content(image(a, "first_frame"), image(b, "last_frame"))}, submitPayload{FirstFrameURL: a, LastFrameURL: b}},
		"content references keep to their role": {"seedance-2.5", relaycommon.TaskSubmitReq{Metadata: content(image(a, "reference_image"))}, submitPayload{ReferenceImageURLs: []string{a}}},
		"content clip, image and voice": {"happywan", relaycommon.TaskSubmitReq{Metadata: content(
			map[string]any{"type": "video_url", "video_url": map[string]any{"url": clip}},
			image(a, ""),
			map[string]any{"type": "audio_url", "audio_url": map[string]any{"url": voice}, "role": "reference_audio"},
		)}, submitPayload{ReferenceImageURLs: []string{a}, ReferenceVideoURLs: []string{clip}, ReferenceAudioURLs: []string{voice}}},
	} {
		t.Run(name, func(t *testing.T) {
			got, err := buildPayload(tc.model, tc.req)
			require.NoError(t, err)
			require.Equal(t, tc.want.FirstFrameURL, got.FirstFrameURL)
			require.Equal(t, tc.want.LastFrameURL, got.LastFrameURL)
			require.Equal(t, tc.want.ReferenceImageURLs, got.ReferenceImageURLs)
			require.Equal(t, tc.want.ReferenceVideoURLs, got.ReferenceVideoURLs)
			require.Equal(t, tc.want.ReferenceAudioURLs, got.ReferenceAudioURLs)
		})
	}
}

func TestParseTaskResult(t *testing.T) {
	adaptor := &TaskAdaptor{}
	for name, tc := range map[string]struct {
		body string
		want relaycommon.TaskInfo
	}{
		"queued":    {queuedBody, relaycommon.TaskInfo{Status: model.TaskStatusQueued}},
		"running":   {`{"id":"vgen_1","status":"running","progress":42}`, relaycommon.TaskInfo{Status: model.TaskStatusInProgress, Progress: "42%"}},
		"not yet":   {`{"id":"vgen_1","status":"running","progress":100}`, relaycommon.TaskInfo{Status: model.TaskStatusInProgress, Progress: "99%"}},
		"succeeded": {doneBody, relaycommon.TaskInfo{Status: model.TaskStatusSuccess, Url: "https://storage.example.com/clip.mp4?sig=1"}},
		"failed":    {failedBody, relaycommon.TaskInfo{Status: model.TaskStatusFailure, Reason: "The content check rejected the prompt."}},
		"cancelled": {`{"id":"vgen_1","status":"cancelled"}`, relaycommon.TaskInfo{Status: model.TaskStatusFailure, Reason: "loopling clip cancelled"}},
	} {
		t.Run(name, func(t *testing.T) {
			got, err := adaptor.ParseTaskResult([]byte(tc.body))
			require.NoError(t, err)
			tc.want.TaskID = "vgen_1"
			require.Equal(t, &tc.want, got)
		})
	}
	for name, body := range map[string]string{
		"rate limited":        busyBody,
		"server error":        oopsBody,
		"gateway page":        pageBody,
		"succeeded, no video": `{"id":"vgen_1","status":"succeeded"}`,
	} {
		t.Run(name, func(t *testing.T) {
			_, err := adaptor.ParseTaskResult([]byte(body))
			require.Error(t, err)
		})
	}
}

func TestFetchTaskKeepsTheKeyOnLoopling(t *testing.T) {
	api := useFakeAPI(t, reply{status: http.StatusOK, body: doneBody})
	adaptor := &TaskAdaptor{}

	_, err := adaptor.FetchTask("https://example.com", "lpl_test", map[string]any{"task_id": "vgen_1"}, "")
	require.ErrorContains(t, err, "leave its base URL empty")
	require.Empty(t, api.sent)

	resp, err := adaptor.FetchTask("https://loopling.ai", "lpl_test", map[string]any{"task_id": "vgen_1"}, "")
	require.NoError(t, err)
	require.Equal(t, http.StatusOK, resp.StatusCode)
	require.Equal(t, "https://loopling.ai/v1/video/generations/vgen_1", api.sent[0].url)
	require.Equal(t, "Bearer lpl_test", api.sent[0].header.Get("Authorization"))
}

func TestConvertToOpenAIVideo(t *testing.T) {
	adaptor := &TaskAdaptor{}
	convert := func(task *model.Task) dto.OpenAIVideo {
		data, err := adaptor.ConvertToOpenAIVideo(task)
		require.NoError(t, err)
		var video dto.OpenAIVideo
		require.NoError(t, common.Unmarshal(data, &video))
		return video
	}

	done := convert(&model.Task{TaskID: "task_public", Status: model.TaskStatusSuccess, Progress: "100%", Data: []byte(doneBody),
		PrivateData: model.TaskPrivateData{ResultURL: "https://storage.example.com/clip.mp4?sig=1"}})
	require.Equal(t, dto.VideoStatusCompleted, done.Status)
	require.Equal(t, "https://storage.example.com/clip.mp4?sig=1", done.Metadata["url"])

	failed := convert(&model.Task{TaskID: "task_public", Status: model.TaskStatusFailure, FailReason: "The content check rejected the prompt.", Data: []byte(failedBody)})
	require.Equal(t, dto.VideoStatusFailed, failed.Status)
	require.Equal(t, &dto.OpenAIVideoError{Message: "The content check rejected the prompt.", Code: "content_rejected"}, failed.Error)
	require.Empty(t, failed.Metadata)
}
