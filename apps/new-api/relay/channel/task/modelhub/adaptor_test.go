package modelhub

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
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func init() {
	gin.SetMode(gin.TestMode)
}

func TestBuildRequestURLNormalizesBaseURL(t *testing.T) {
	t.Parallel()

	adaptor := &TaskAdaptor{}
	adaptor.Init(&relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelBaseUrl: "https://modelhub.cc/v1/",
			ApiKey:         "pk_test",
		},
	})
	url1, err := adaptor.BuildRequestURL(nil)
	require.NoError(t, err)
	require.Equal(t, "https://modelhub.cc/v1/videos/generations", url1)

	defaultAdaptor := &TaskAdaptor{}
	defaultAdaptor.Init(&relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelBaseUrl: "",
			ApiKey:         "pk_test",
		},
	})
	url2, err := defaultAdaptor.BuildRequestURL(nil)
	require.NoError(t, err)
	require.Equal(t, "https://modelhub.cc/v1/videos/generations", url2)
}

func TestBuildRequestHeaderSetsAuthAndUserAgent(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}
	adaptor.Init(&relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelBaseUrl: "https://modelhub.cc",
			ApiKey:         "pk_demo",
		},
	})
	req := httptest.NewRequest(http.MethodPost, "https://modelhub.cc/v1/videos/generations", nil)
	require.NoError(t, adaptor.BuildRequestHeader(nil, req, nil))
	require.Equal(t, "application/json", req.Header.Get("Content-Type"))
	require.Equal(t, "application/json", req.Header.Get("Accept"))
	require.Equal(t, "Bearer pk_demo", req.Header.Get("Authorization"))
	require.Equal(t, userAgent, req.Header.Get("User-Agent"))
}

func TestBuildSubmitPayloadOmniReferenceNumberedFilesAndExplicitFalseAudio(t *testing.T) {
	t.Parallel()
	payload, err := BuildSubmitPayload("seedance-2.6-flash", relaycommon.TaskSubmitReq{
		Prompt:          "Camera pushes forward referencing @image_file_1 and @video_file_1",
		Duration:        8,
		AspectRatio:     "9:16",
		Resolution:      "1080p",
		ReferenceImages: []string{"https://example.com/char.png", "https://example.com/prop.png"},
		VideoReferences: []relaycommon.TaskVideoReference{{URL: "https://example.com/motion.mp4"}},
		ReferenceAudios: []string{"https://example.com/bgm.mp3"},
		Metadata: map[string]interface{}{
			"generate_audio": false,
		},
	})
	require.NoError(t, err)
	require.Equal(t, "seedance-2.6-flash", payload["model"])
	require.Equal(t, "Camera pushes forward referencing @image_file_1 and @video_file_1", payload["prompt"])
	require.Equal(t, 8, payload["duration"])
	require.Equal(t, "9:16", payload["ratio"])
	require.Equal(t, "1080p", payload["resolution"])
	require.Equal(t, "omni_reference", payload["functionMode"])
	require.Equal(t, "https://example.com/char.png", payload["image_file_1"])
	require.Equal(t, "https://example.com/prop.png", payload["image_file_2"])
	require.Equal(t, "https://example.com/motion.mp4", payload["video_file_1"])
	require.Equal(t, "https://example.com/bgm.mp3", payload["audio_file_1"])

	genAudio, exists := payload["generate_audio"]
	require.True(t, exists, "explicit false generate_audio must be preserved")
	require.Equal(t, false, genAudio)
}

func TestBuildSubmitPayloadFirstLastFramesAndKlingDefault(t *testing.T) {
	t.Parallel()

	keyframePayload, err := BuildSubmitPayload("seedance-2.5", relaycommon.TaskSubmitReq{
		Prompt:     "Smooth camera glide from opening frame to closing frame",
		Seconds:    "6",
		StartFrame: "https://example.com/first.jpg",
		EndFrame:   "https://example.com/last.jpg",
	})
	require.NoError(t, err)
	require.Equal(t, "first_last_frames", keyframePayload["functionMode"])
	require.Equal(t, 6, keyframePayload["duration"])
	require.Equal(t, "https://example.com/first.jpg", keyframePayload["image_file_1"])
	require.Equal(t, "https://example.com/last.jpg", keyframePayload["image_file_2"])
	_, hasResolution := keyframePayload["resolution"]
	require.False(t, hasResolution)

	klingPayload, err := BuildSubmitPayload("kling-4.5-preview", relaycommon.TaskSubmitReq{
		Prompt:   "Drone tracking shot over coastal cliffs",
		Duration: 10,
	})
	require.NoError(t, err)
	require.Equal(t, "first_last_frames", klingPayload["functionMode"])
	_, hasKlingResolution := klingPayload["resolution"]
	require.False(t, hasKlingResolution, "resolution should be omitted when client does not specify one")
}

func TestBuildSubmitPayloadMultiImageDefaultsToOmniReference(t *testing.T) {
	t.Parallel()
	payload, err := BuildSubmitPayload("seedance-2.6", relaycommon.TaskSubmitReq{
		Prompt: "Combine character from @image_file_1 and background from @image_file_2",
		Images: []string{"https://example.com/a.jpg", "https://example.com/b.jpg"},
	})
	require.NoError(t, err)
	require.Equal(t, "omni_reference", payload["functionMode"])
	require.Equal(t, "https://example.com/a.jpg", payload["image_file_1"])
	require.Equal(t, "https://example.com/b.jpg", payload["image_file_2"])
}

func TestBuildSubmitPayloadDerivesRatioAndResolutionFromPixelSize(t *testing.T) {
	t.Parallel()
	payload, err := BuildSubmitPayload("seedance-2.0-mini", relaycommon.TaskSubmitReq{
		Prompt: "Sunrise over misty pine ridge",
		Size:   "1280x720",
	})
	require.NoError(t, err)
	require.Equal(t, "16:9", payload["ratio"])
	require.Equal(t, "720p", payload["resolution"])
	require.Equal(t, defaultVideoDurationS, payload["duration"])
}

func TestBuildSubmitPayloadValidationErrors(t *testing.T) {
	t.Parallel()

	_, err := BuildSubmitPayload("seedance-2.6", relaycommon.TaskSubmitReq{Prompt: "   "})
	require.ErrorContains(t, err, "prompt is required")

	_, err = BuildSubmitPayload("seedance-2.6", relaycommon.TaskSubmitReq{Prompt: "test", Duration: 120})
	require.ErrorContains(t, err, "duration must be between 1 and 60")

	_, err = BuildSubmitPayload("seedance-2.6", relaycommon.TaskSubmitReq{Prompt: "test", AspectRatio: "5:7"})
	require.ErrorContains(t, err, "unsupported ratio")

	_, err = BuildSubmitPayload("seedance-2.6", relaycommon.TaskSubmitReq{Prompt: "test", Resolution: "999p"})
	require.ErrorContains(t, err, "unsupported resolution")

	_, err = BuildSubmitPayload("seedance-2.6", relaycommon.TaskSubmitReq{Prompt: "test", Mode: "invalid_mode"})
	require.ErrorContains(t, err, "unsupported functionMode")
}

func TestDoResponseExtractsTaskIDAndHandlesErrors(t *testing.T) {
	t.Parallel()

	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", nil)

	adaptor := &TaskAdaptor{}
	resp := &http.Response{
		StatusCode: http.StatusOK,
		Body:       io.NopCloser(strings.NewReader(`{"task_id":"vid_task_8f9a2b3c4d5e","status":"submitted"}`)),
	}
	info := &relaycommon.RelayInfo{
		OriginModelName: "seedance-2.6-flash",
		TaskRelayInfo:   &relaycommon.TaskRelayInfo{PublicTaskID: "task_public_001"},
	}

	taskID, rawBody, taskErr := adaptor.DoResponse(ctx, resp, info)
	require.Nil(t, taskErr)
	require.Equal(t, "vid_task_8f9a2b3c4d5e", taskID)
	require.NotEmpty(t, rawBody)

	var clientResp dto.OpenAIVideo
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &clientResp))
	require.Equal(t, "task_public_001", clientResp.ID)
	require.Equal(t, "seedance-2.6-flash", clientResp.Model)

	errRecorder := httptest.NewRecorder()
	errCtx, _ := gin.CreateTestContext(errRecorder)
	errResp := &http.Response{
		StatusCode: http.StatusUnauthorized,
		Body:       io.NopCloser(strings.NewReader(`{"error":{"message":"invalid api key","type":"authentication_error","code":"-2010"}}`)),
	}
	_, _, taskErr = adaptor.DoResponse(errCtx, errResp, info)
	require.NotNil(t, taskErr)
	require.Equal(t, http.StatusUnauthorized, taskErr.StatusCode)
	require.Equal(t, "invalid api key", taskErr.Message)
}

func TestFetchTaskUsesNormalizedPollURLAndHeaders(t *testing.T) {
	t.Parallel()
	var gotPath string
	var gotAuth string
	var gotUA string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		gotAuth = r.Header.Get("Authorization")
		gotUA = r.Header.Get("User-Agent")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"task_id":"vid_task_1","status":"completed","result":{"url":"https://cdn.example.com/out.mp4"}}`))
	}))
	defer server.Close()

	adaptor := &TaskAdaptor{}
	resp, err := adaptor.FetchTask(server.URL+"/v1", "pk_demo", map[string]any{"task_id": "vid_task_1"}, "")
	require.NoError(t, err)
	defer resp.Body.Close()

	require.Equal(t, "/v1/videos/tasks/vid_task_1", gotPath)
	require.Equal(t, "Bearer pk_demo", gotAuth)
	require.Equal(t, userAgent, gotUA)
}

func TestParseTaskResultHandlesStatusesAndProgressFormats(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}

	submitted, err := adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"submitted","progress":0}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusQueued, submitted.Status)

	notStart, err := adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"not_start"}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusQueued, notStart.Status)

	processing, err := adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"processing","progress":"45%"}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusInProgress, processing.Status)
	require.Equal(t, "45%", processing.Progress)

	completed, err := adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"completed","result":{"url":"https://cdn.example.com/final.mp4"}}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusSuccess, completed.Status)
	require.Equal(t, "100%", completed.Progress)
	require.Equal(t, "https://cdn.example.com/final.mp4", completed.Url)

	_, err = adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"completed"}`))
	require.ErrorContains(t, err, "without a result video URL")

	failedObj, err := adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"failed","error":{"code":"moderation_blocked","message":"blocked by safety filter"}}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusFailure, failedObj.Status)
	require.Equal(t, "blocked by safety filter", failedObj.Reason)

	blockedStr, err := adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"blocked","error":"content rejected"}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusFailure, blockedStr.Status)
	require.Equal(t, "content rejected", blockedStr.Reason)

	_, err = adaptor.ParseTaskResult([]byte(`{"task_id":"t1","status":"mystery_state"}`))
	require.ErrorContains(t, err, "unknown status")
}

func TestConvertToOpenAIVideoPropagatesMetadataAndError(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}

	okBytes, err := adaptor.ConvertToOpenAIVideo(&model.Task{
		TaskID: "task_pub_1",
		Status: model.TaskStatusSuccess,
		Properties: model.Properties{
			OriginModelName: "seedance-2.6",
		},
		Data: []byte(`{"task_id":"vid_1","status":"completed","duration":10,"ratio":"16:9","result":{"url":"https://cdn.example.com/clip.mp4"}}`),
	})
	require.NoError(t, err)
	var okVideo dto.OpenAIVideo
	require.NoError(t, common.Unmarshal(okBytes, &okVideo))
	require.Equal(t, "task_pub_1", okVideo.ID)
	require.Equal(t, "10", okVideo.Seconds)
	require.Equal(t, "16:9", okVideo.Size)
	require.Equal(t, "https://cdn.example.com/clip.mp4", okVideo.Metadata["url"])

	failBytes, err := adaptor.ConvertToOpenAIVideo(&model.Task{
		TaskID: "task_pub_2",
		Status: model.TaskStatusFailure,
		Properties: model.Properties{
			OriginModelName: "seedance-2.5",
		},
		Data: []byte(`{"task_id":"vid_2","status":"failed","error":{"code":"insufficient_quota","message":"credit balance too low"}}`),
	})
	require.NoError(t, err)
	var failVideo dto.OpenAIVideo
	require.NoError(t, common.Unmarshal(failBytes, &failVideo))
	require.NotNil(t, failVideo.Error)
	require.Equal(t, "credit balance too low", failVideo.Error.Message)
	require.Equal(t, "insufficient_quota", failVideo.Error.Code)
}
