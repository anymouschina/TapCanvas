package haryai

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

const seedance = "doubao-seedance-2-5-260628"

func payloadFor(t *testing.T, modelName, body string) (string, error) {
	t.Helper()
	var req relaycommon.TaskSubmitReq
	require.NoError(t, common.Unmarshal([]byte(body), &req))
	payload, err := buildSubmitPayload(modelName, req)
	if err != nil {
		return "", err
	}
	data, err := common.Marshal(payload)
	require.NoError(t, err)
	return string(data), nil
}

func TestBuildSubmitPayload(t *testing.T) {
	cases := []struct{ name, model, body, want string }{
		{
			"Seedance text to video", seedance,
			`{"prompt":"a cat","duration":5,"resolution":"720p","aspect_ratio":"16:9","seed":0,"metadata":{"vendor":"v","generate_audio":false}}`,
			`{"model":"doubao-seedance-2-5-260628","content":[{"type":"text","text":"a cat"}],"duration":5,"resolution":"720p","ratio":"16:9","generate_audio":false,"seed":0}`,
		},
		{
			"Seedance keeps the roles the canvas sends", seedance,
			`{"prompt":"a cat","duration":5,"metadata":{"content":[
				{"type":"image_url","role":"first_frame","image_url":{"url":"https://example.com/1.png"}},
				{"type":"image_url","role":"last_frame","image_url":{"url":"https://example.com/2.png"}}]}}`,
			`{"model":"doubao-seedance-2-5-260628","content":[{"type":"text","text":"a cat"},
				{"type":"image_url","role":"first_frame","image_url":{"url":"https://example.com/1.png"}},
				{"type":"image_url","role":"last_frame","image_url":{"url":"https://example.com/2.png"}}],"duration":5}`,
		},
		{
			"Seedance references", seedance,
			`{"prompt":"a cat","seconds":"8","size":"9:16","images":["https://example.com/1.png"],
				"reference_videos":["https://example.com/1.mp4"],"audios":["https://example.com/1.mp3"]}`,
			`{"model":"doubao-seedance-2-5-260628","content":[{"type":"text","text":"a cat"},
				{"type":"image_url","role":"reference_image","image_url":{"url":"https://example.com/1.png"}},
				{"type":"video_url","role":"reference_video","video_url":{"url":"https://example.com/1.mp4"}},
				{"type":"audio_url","role":"reference_audio","audio_url":{"url":"https://example.com/1.mp3"}}],"duration":8,"ratio":"9:16"}`,
		},
		{
			"Kling single image is the first frame", "kling-4.5-preview",
			`{"prompt":"a cat","duration":3,"resolution":"1080p","images":["https://example.com/1.png"]}`,
			`{"model":"kling-4.5-preview","content":[{"type":"text","text":"a cat"},
				{"type":"image_url","role":"first_frame","image_url":{"url":"https://example.com/1.png"}}],"duration":3,"resolution":"1080p"}`,
		},
		{
			"HappyWan in the DashScope format", "happywan",
			`{"prompt":"a cat","duration":5,"resolution":"720p","aspect_ratio":"16:9","start_frame":"https://example.com/1.png",
				"images":["https://example.com/1.png"],"metadata":{"audio":true}}`,
			`{"model":"happywan","input":{"prompt":"a cat","media":[{"type":"first_frame","url":"https://example.com/1.png"}]},
				"parameters":{"duration":5,"resolution":"720P","ratio":"16:9","audio":true}}`,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := payloadFor(t, tc.model, tc.body)
			require.NoError(t, err)
			require.JSONEq(t, tc.want, got)
		})
	}
}

func TestBuildSubmitPayloadRejects(t *testing.T) {
	cases := []struct{ name, model, body, want string }{
		{"no duration", seedance, `{"prompt":"a cat"}`, "duration is required"},
		{"pixels alone", seedance, `{"prompt":"a cat","duration":5,"size":"1280x720"}`, "send resolution and aspect_ratio"},
		{"Kling references", "kling-4.5-preview-cn", `{"prompt":"a cat","duration":5,"images":["https://example.com/1.png","https://example.com/2.png"]}`, "first and a last frame only"},
		{"an unknown content item", seedance, `{"prompt":"a cat","duration":5,"metadata":{"content":[{"type":"draft_task","draft_task":{"id":"t"}}]}}`, "unsupported metadata.content"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := payloadFor(t, tc.model, tc.body)
			require.ErrorContains(t, err, tc.want)
		})
	}
}

// submit runs DoRequest and, on a 200, DoResponse, the way the relay does.
func submit(t *testing.T, modelName string, handler http.HandlerFunc) (*http.Response, string, *dto.TaskError, *http.Request) {
	t.Helper()
	service.InitHttpClient()
	gin.SetMode(gin.TestMode)
	var received *http.Request
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Nil(t, received, "the task was submitted twice")
		received = r
		handler(w, r)
	}))
	defer server.Close()
	ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", nil)
	info := &relaycommon.RelayInfo{
		TaskRelayInfo: &relaycommon.TaskRelayInfo{PublicTaskID: "task_public"},
		ChannelMeta:   &relaycommon.ChannelMeta{ChannelBaseUrl: server.URL + "/v1", ApiKey: "sk-test", UpstreamModelName: modelName},
	}
	adaptor := &TaskAdaptor{}
	adaptor.Init(info)
	resp, err := adaptor.DoRequest(ctx, info, strings.NewReader(`{}`))
	require.NoError(t, err)
	if resp.StatusCode != http.StatusOK {
		return resp, "", nil, received
	}
	taskID, _, taskErr := adaptor.DoResponse(ctx, resp, info)
	return resp, taskID, taskErr, received
}

func reply(status int, body string) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = io.WriteString(w, body)
	}
}

func TestSubmit(t *testing.T) {
	_, taskID, taskErr, req := submit(t, seedance, reply(200, `{"id":"t1"}`))
	require.Nil(t, taskErr)
	require.Equal(t, "t1", taskID)
	require.Equal(t, "/api/v3/contents/generations/tasks", req.URL.Path)
	require.Equal(t, "Bearer sk-test", req.Header.Get("Authorization"))
	require.Empty(t, req.Header.Get("X-DashScope-Async"))

	_, taskID, taskErr, req = submit(t, "wan3.0-video", reply(200, `{"request_id":"r","output":{"task_id":"t2","task_status":"PENDING"}}`))
	require.Nil(t, taskErr)
	require.Equal(t, "dashscope:t2", taskID)
	require.Equal(t, "/api/v1/services/aigc/video-generation/video-synthesis", req.URL.Path)
	require.Equal(t, "enable", req.Header.Get("X-DashScope-Async"))
}

func TestUnknownSubmitOutcomeIsNeverRetried(t *testing.T) {
	drop := func(w http.ResponseWriter, _ *http.Request) {
		conn, _, err := w.(http.Hijacker).Hijack()
		require.NoError(t, err)
		_ = conn.Close()
	}
	resp, _, _, _ := submit(t, seedance, drop)
	require.Equal(t, http.StatusGatewayTimeout, resp.StatusCode)

	resp, _, _, _ = submit(t, seedance, reply(500, `{"error":{"code":"InternalServiceError","message":"Task request failed"}}`))
	require.Equal(t, http.StatusGatewayTimeout, resp.StatusCode)

	for _, modelName := range []string{seedance, "happywan"} {
		_, _, taskErr, _ := submit(t, modelName, reply(200, `<html>`))
		require.NotNil(t, taskErr)
		require.Equal(t, http.StatusGatewayTimeout, taskErr.StatusCode)
	}

	for _, status := range []int{402, 429, 503} {
		resp, _, _, _ = submit(t, seedance, reply(status, `{"error":{"message":"refused"}}`))
		require.Equal(t, status, resp.StatusCode)
	}
}

func TestPollFollowsTheFormatOfTheTask(t *testing.T) {
	service.InitHttpClient()
	var paths []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		paths = append(paths, r.URL.Path)
	}))
	defer server.Close()
	for _, taskID := range []string{"t1", "dashscope:t2"} {
		resp, err := (&TaskAdaptor{}).FetchTask(server.URL+"/v1", "sk-test", map[string]any{"task_id": taskID}, "")
		require.NoError(t, err)
		_ = resp.Body.Close()
	}
	require.Equal(t, []string{"/api/v3/contents/generations/tasks/t1", "/api/v1/tasks/t2"}, paths)
}

func TestParseAndConvertResults(t *testing.T) {
	cases := []struct{ name, body, status, url, reason string }{
		{"ark running", `{"id":"t","status":"running"}`, model.TaskStatusInProgress, "", ""},
		{"ark succeeded", `{"id":"t","status":"succeeded","content":{"video_url":"https://api.haryai.com/v.mp4"},"usage":{"completion_tokens":9,"total_tokens":9}}`, model.TaskStatusSuccess, "https://api.haryai.com/v.mp4", ""},
		{"ark failed", `{"id":"t","status":"failed","error":{"code":"InvalidParameter","message":"refused"}}`, model.TaskStatusFailure, "", "refused"},
		{"ark poll error keeps the task open", `{"error":{"code":"InternalServiceError","message":"retry later"}}`, model.TaskStatusInProgress, "", ""},
		{"dashscope pending", `{"output":{"task_id":"t","task_status":"PENDING"}}`, model.TaskStatusQueued, "", ""},
		{"dashscope succeeded", `{"output":{"task_id":"t","task_status":"SUCCEEDED","video_url":"https://api.haryai.com/v.mp4"}}`, model.TaskStatusSuccess, "https://api.haryai.com/v.mp4", ""},
		{"dashscope failed", `{"output":{"task_id":"t","task_status":"FAILED","code":"DataInspectionFailed","message":"moderated"}}`, model.TaskStatusFailure, "", "moderated"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			info, err := (&TaskAdaptor{}).ParseTaskResult([]byte(tc.body))
			require.NoError(t, err)
			require.Equal(t, tc.status, info.Status)
			require.Equal(t, tc.url, info.Url)
			require.Contains(t, info.Reason, tc.reason)

			converted, err := (&TaskAdaptor{}).ConvertToOpenAIVideo(&model.Task{TaskID: "task_public", Data: []byte(tc.body)})
			require.NoError(t, err)
			require.Contains(t, string(converted), "task_public")
			require.Contains(t, string(converted), tc.url)
		})
	}
}
