package imagineart

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func init() {
	gin.SetMode(gin.TestMode)
	service.InitHttpClient()
}

func TestBuildSubmitPayloadHappyWanTextToVideoPreservesExplicitFalseAudio(t *testing.T) {
	t.Parallel()
	payload, err := buildSubmitPayload(modelHappyWan, relaycommon.TaskSubmitReq{
		Model:       modelHappyWan,
		Prompt:      "a drone shot over the harbour at dawn",
		Duration:    8,
		Resolution:  "720p",
		AspectRatio: "16:9",
		Metadata:    map[string]any{"generate_audio": false},
	})
	require.NoError(t, err)
	require.Equal(t, modelHappyWan, payload.Model)
	require.Equal(t, "720P", payload.Input["resolution"])
	require.Equal(t, 8, payload.Input["duration"])
	require.Equal(t, false, payload.Input["generate_audio"])
}

func TestBuildSubmitPayloadHappyWanRejectsMediaAndBadSpec(t *testing.T) {
	t.Parallel()
	_, err := buildSubmitPayload(modelHappyWan, relaycommon.TaskSubmitReq{
		Model: modelHappyWan, Prompt: "x",
		Images: []string{"https://example.com/a.png"},
	})
	require.ErrorContains(t, err, "takes no reference media")

	_, err = buildSubmitPayload(modelHappyWan, relaycommon.TaskSubmitReq{
		Model: modelHappyWan, Prompt: "x", Duration: 60,
	})
	require.ErrorContains(t, err, "between 2 and 45")

	_, err = buildSubmitPayload(modelHappyWan, relaycommon.TaskSubmitReq{
		Model: modelHappyWan, Prompt: "x", Resolution: "4K",
	})
	require.ErrorContains(t, err, "480P, 720P, or 1080P")

	seed := 7
	_, err = buildSubmitPayload(modelHappyWan, relaycommon.TaskSubmitReq{
		Model: modelHappyWan, Prompt: "x", Seed: &seed,
	})
	require.ErrorContains(t, err, "seed is not supported")
}

func TestBuildSubmitPayloadFramesKeepRoles(t *testing.T) {
	t.Parallel()
	payload, err := buildSubmitPayload(modelHappyWanFrames, relaycommon.TaskSubmitReq{
		Model:      modelHappyWanFrames,
		Prompt:     "the door opens",
		StartFrame: "https://example.com/first.png",
		EndFrame:   "https://example.com/last.png",
		Size:       "1280x720",
		Seconds:    "5",
	})
	require.NoError(t, err)
	require.Equal(t, "https://example.com/first.png", payload.Input["image_url"])
	require.Equal(t, "https://example.com/last.png", payload.Input["end_image_url"])
	require.Equal(t, "720P", payload.Input["resolution"])
	require.Equal(t, "16:9", payload.Input["aspect_ratio"])
	require.Equal(t, 5, payload.Input["duration"])

	// Canvas metadata.content roles survive as frames, not references.
	payload, err = buildSubmitPayload(modelHappyWanFrames, relaycommon.TaskSubmitReq{
		Model:  modelHappyWanFrames,
		Prompt: "the door opens",
		Metadata: map[string]any{"content": []any{
			map[string]any{"type": "text", "text": "the door opens"},
			map[string]any{"type": "image_url", "role": "first_frame",
				"image_url": map[string]any{"url": "https://example.com/first.png"}},
			map[string]any{"type": "image_url", "role": "last_frame",
				"image_url": map[string]any{"url": "https://example.com/last.png"}},
		}},
	})
	require.NoError(t, err)
	require.Equal(t, "https://example.com/first.png", payload.Input["image_url"])
	require.Equal(t, "https://example.com/last.png", payload.Input["end_image_url"])

	_, err = buildSubmitPayload(modelHappyWanFrames, relaycommon.TaskSubmitReq{
		Model: modelHappyWanFrames, Prompt: "x",
	})
	require.ErrorContains(t, err, "image_url is required")
}

func TestBuildSubmitPayloadReferences(t *testing.T) {
	t.Parallel()
	payload, err := buildSubmitPayload(modelHappyWanReferences, relaycommon.TaskSubmitReq{
		Model:           modelHappyWanReferences,
		Prompt:          "same jacket, new street",
		Images:          []string{"https://example.com/jacket.png"},
		ReferenceVideos: []string{"https://example.com/walk.mp4"},
		ReferenceAudios: []string{"https://example.com/theme.mp3"},
	})
	require.NoError(t, err)
	require.Equal(t, []string{"https://example.com/jacket.png"}, payload.Input["reference_image_urls"])
	require.Equal(t, []string{"https://example.com/walk.mp4"}, payload.Input["reference_video_urls"])
	require.Equal(t, []string{"https://example.com/theme.mp3"}, payload.Input["reference_audio_urls"])

	_, err = buildSubmitPayload(modelHappyWanReferences, relaycommon.TaskSubmitReq{
		Model: modelHappyWanReferences, Prompt: "x",
	})
	require.ErrorContains(t, err, "at least one reference")

	_, err = buildSubmitPayload(modelHappyWanReferences, relaycommon.TaskSubmitReq{
		Model: modelHappyWanReferences, Prompt: "x",
		StartFrame: "https://example.com/first.png",
	})
	require.ErrorContains(t, err, "frames belong to")
}

func TestBuildSubmitPayloadFrameModel(t *testing.T) {
	t.Parallel()
	payload, err := buildSubmitPayload(modelFrame, relaycommon.TaskSubmitReq{
		Model:      modelFrame,
		Prompt:     "she says the line to camera",
		Resolution: "720P",
		Images:     []string{"https://example.com/portrait.png"},
		Audios:     []string{"https://example.com/line.mp3"},
	})
	require.NoError(t, err)
	require.Equal(t, "https://example.com/portrait.png", payload.Input["image_url"])
	require.Equal(t, "https://example.com/line.mp3", payload.Input["audio_url"])
	require.Equal(t, "720p", payload.Input["resolution"])
	require.NotContains(t, payload.Input, "duration")

	_, err = buildSubmitPayload(modelFrame, relaycommon.TaskSubmitReq{
		Model: modelFrame, Resolution: "720p",
		Images: []string{"https://example.com/portrait.png"},
	})
	require.ErrorContains(t, err, "audio_url is required")

	_, err = buildSubmitPayload(modelFrame, relaycommon.TaskSubmitReq{
		Model: modelFrame, Resolution: "1080p",
		Images: []string{"https://example.com/portrait.png"},
		Audios: []string{"https://example.com/line.mp3"},
	})
	require.ErrorContains(t, err, "480p or 720p")
}

func TestBuildSubmitPayloadRejectsNonHTTPSMedia(t *testing.T) {
	t.Parallel()
	_, err := buildSubmitPayload(modelHappyWanFrames, relaycommon.TaskSubmitReq{
		Model: modelHappyWanFrames, Prompt: "x",
		StartFrame: "data:image/png;base64,AAAA",
	})
	require.ErrorContains(t, err, "public https URL")
}

func TestDoResponseReturnsGenerationIDAndQueuedVideo(t *testing.T) {
	t.Parallel()
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", nil)
	info := &relaycommon.RelayInfo{OriginModelName: modelHappyWan, TaskRelayInfo: &relaycommon.TaskRelayInfo{PublicTaskID: "task_123"}}
	resp := &http.Response{
		StatusCode: http.StatusOK,
		Header:     make(http.Header),
		Body:       io.NopCloser(strings.NewReader(`{"status":"success","data":{"id":"gen_9","status":"processing"}}`)),
	}
	taskID, _, taskErr := (&TaskAdaptor{}).DoResponse(ctx, resp, info)
	require.Nil(t, taskErr)
	require.Equal(t, "gen_9", taskID)
	require.Contains(t, recorder.Body.String(), `"id":"task_123"`)
	require.Contains(t, recorder.Body.String(), `"status":"queued"`)
}

func TestDoResponseSubmitErrorKeepsUpstreamStatus(t *testing.T) {
	t.Parallel()
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", nil)
	info := &relaycommon.RelayInfo{OriginModelName: modelHappyWan, TaskRelayInfo: &relaycommon.TaskRelayInfo{PublicTaskID: "task_123"}}
	resp := &http.Response{
		StatusCode: http.StatusBadRequest,
		Header:     make(http.Header),
		Body:       io.NopCloser(strings.NewReader(`{"status":"error","message":"duration is too long"}`)),
	}
	_, _, taskErr := (&TaskAdaptor{}).DoResponse(ctx, resp, info)
	require.NotNil(t, taskErr)
	require.Equal(t, http.StatusBadRequest, taskErr.StatusCode)
	require.Contains(t, taskErr.Message, "duration is too long")
}

func TestParseTaskResultStates(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}

	info, err := adaptor.ParseTaskResult([]byte(`{"status":"success","data":{"id":"gen_1","status":"processing"}}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusInProgress, info.Status)

	info, err = adaptor.ParseTaskResult([]byte(
		`{"status":"success","data":{"id":"gen_1","status":"completed","videos":[{"url":"https://cdn.example.com/v.mp4"}]}}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusSuccess, info.Status)
	require.Equal(t, "https://cdn.example.com/v.mp4", info.Url)

	info, err = adaptor.ParseTaskResult([]byte(
		`{"status":"success","data":{"id":"gen_1","status":"failed","message":"content rejected"}}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusFailure, info.Status)
	require.Equal(t, "content rejected", info.Reason)

	_, err = adaptor.ParseTaskResult([]byte(
		`{"status":"success","data":{"id":"gen_1","status":"completed","videos":[]}}`))
	require.ErrorContains(t, err, "without any video URL")

	_, err = adaptor.ParseTaskResult([]byte(
		`{"status":"success","data":{"id":"gen_1","status":"melted"}}`))
	require.ErrorContains(t, err, "unknown status")
}

func TestFetchTaskPollsGenerationStatusWithBearerKey(t *testing.T) {
	t.Parallel()
	var gotPath, gotAuth string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		gotAuth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"success","data":{"id":"gen_1","status":"processing"}}`))
	}))
	defer server.Close()

	resp, err := (&TaskAdaptor{}).FetchTask(server.URL+"/v1", "test-key", map[string]any{"task_id": "gen_1"}, "")
	require.NoError(t, err)
	defer resp.Body.Close()
	require.Equal(t, http.StatusOK, resp.StatusCode)
	require.Equal(t, "/v1/generations/gen_1/status", gotPath)
	require.Equal(t, "Bearer test-key", gotAuth)
}

func TestConvertToOpenAIVideoCarriesResultURL(t *testing.T) {
	t.Parallel()
	task := &model.Task{
		TaskID:     "task_123",
		Status:     model.TaskStatusSuccess,
		Progress:   "100%",
		Properties: model.Properties{OriginModelName: modelHappyWan},
		Data:       []byte(`{"status":"success","data":{"id":"gen_1","status":"completed","videos":[{"url":"https://cdn.example.com/v.mp4"}]}}`),
	}
	data, err := (&TaskAdaptor{}).ConvertToOpenAIVideo(task)
	require.NoError(t, err)
	var decoded map[string]any
	require.NoError(t, common.Unmarshal(data, &decoded))
	require.Equal(t, "task_123", decoded["id"])
	metadata, _ := decoded["metadata"].(map[string]any)
	require.Equal(t, "https://cdn.example.com/v.mp4", metadata["url"])
}

func TestDoRequestNormalizes202AcceptedToOK(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Equal(t, "/v1/video/generate", r.URL.Path)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusAccepted)
		_, _ = w.Write([]byte(`{"status":"success","data":{"id":"gen_202","status":"processing"}}`))
	}))
	defer server.Close()

	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", strings.NewReader(`{}`))
	info := &relaycommon.RelayInfo{
		OriginModelName: modelHappyWan,
		ChannelMeta:     &relaycommon.ChannelMeta{ChannelBaseUrl: server.URL, ApiKey: "test-key"},
		TaskRelayInfo:   &relaycommon.TaskRelayInfo{PublicTaskID: "task_123"},
	}
	adaptor := &TaskAdaptor{}
	adaptor.Init(info)
	resp, err := adaptor.DoRequest(ctx, info, strings.NewReader(`{"model":"happy-wan"}`))
	require.NoError(t, err)
	defer resp.Body.Close()
	// RelayTaskSubmit rejects anything but 200; the accepted, billed job
	// must reach DoResponse instead of being discarded as a failure.
	require.Equal(t, http.StatusOK, resp.StatusCode)
	taskID, _, taskErr := adaptor.DoResponse(ctx, resp, info)
	require.Nil(t, taskErr)
	require.Equal(t, "gen_202", taskID)
}

func TestParseTaskResultUnknownStatusWithMessageKeepsPolling(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}
	for _, body := range []string{
		`{"status":"error","message":"upstream hiccup","data":{"id":"gen_1","status":""}}`,
		`{"status":"success","data":{"id":"gen_1","status":"melted","message":"odd state"}}`,
		`{"status":"error","message":"no data at all"}`,
	} {
		info, err := adaptor.ParseTaskResult([]byte(body))
		require.Nil(t, info, body)
		require.ErrorContains(t, err, "unknown status", body)
	}
}

func TestValidateRequestUsesMappedModel(t *testing.T) {
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	body := `{"model":"studio-video","prompt":"x","images":["https://example.com/a.png"]}`
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", strings.NewReader(body))
	ctx.Request.Header.Set("Content-Type", "application/json")
	// The client-facing name maps to the text-to-video model, which takes
	// no reference media; validation must use the mapped spec.
	ctx.Set("model_mapping", `{"studio-video":"happy-wan"}`)
	info := &relaycommon.RelayInfo{OriginModelName: "studio-video", TaskRelayInfo: &relaycommon.TaskRelayInfo{}}
	taskErr := (&TaskAdaptor{}).ValidateRequestAndSetAction(ctx, info)
	require.NotNil(t, taskErr)
	require.Contains(t, taskErr.Message, "takes no reference media")
}
