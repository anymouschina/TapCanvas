package wanyou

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

func TestBuildRequestURLRoutesProtocolAAndProtocolB(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}
	adaptor.Init(&relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelBaseUrl: "https://lxmone.xyz/v1/",
			ApiKey:         "sk-test",
		},
	})

	urlA, err := adaptor.BuildRequestURL(&relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{UpstreamModelName: "seedance2.5-720s"},
	})
	require.NoError(t, err)
	require.Equal(t, "https://lxmone.xyz/v1/videos", urlA)

	urlB, err := adaptor.BuildRequestURL(&relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{UpstreamModelName: "seedance-2-5-hc"},
	})
	require.NoError(t, err)
	require.Equal(t, "https://lxmone.xyz/v1/videos/generations", urlB)

	urlMinimaxB, err := adaptor.BuildRequestURL(&relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{UpstreamModelName: "minimax-h3-b"},
	})
	require.NoError(t, err)
	require.Equal(t, "https://lxmone.xyz/v1/videos/generations", urlMinimaxB)
}

func TestBuildSubmitPayloadSeedance25NativeAssets(t *testing.T) {
	t.Parallel()
	payload, err := BuildSubmitPayload("seedance2.5-720s", relaycommon.TaskSubmitReq{
		Prompt:      "slow cinematic dolly push toward the subject",
		Duration:    10,
		AspectRatio: "9:16",
		Images: []string{
			"data:image/png;base64,iVBORw0KGgo=",
			"https://example.com/char.png",
		},
		ReferenceAudios: []string{"https://example.com/bgm.mp3"},
	})
	require.NoError(t, err)

	native, ok := payload.(nativeAssetsPayload)
	require.True(t, ok)
	require.Equal(t, "seedance2.5-720s", native.Model)
	require.Equal(t, 10, native.Duration)
	require.Equal(t, "9:16", native.Size)
	require.Contains(t, native.Prompt, "@image1")
	require.Contains(t, native.Prompt, "@image2")
	require.Contains(t, native.Prompt, "@audio1")
	require.Len(t, native.Assets, 3)
	require.Equal(t, nativeAsset{Category: "image", DataBase64: "iVBORw0KGgo="}, native.Assets[0])
	require.Equal(t, nativeAsset{Category: "image", URL: "https://example.com/char.png"}, native.Assets[1])
	require.Equal(t, nativeAsset{Category: "audio", URL: "https://example.com/bgm.mp3"}, native.Assets[2])
}

func TestBuildSubmitPayloadSeedance25RequiresReferenceMedia(t *testing.T) {
	t.Parallel()
	_, err := BuildSubmitPayload("seedance2.5-720s", relaycommon.TaskSubmitReq{
		Prompt:   "text only prompt",
		Duration: 8,
	})
	require.ErrorContains(t, err, "require at least one reference image or video")
}

func TestBuildSubmitPayloadStandardProtocolAAndZeroSeed(t *testing.T) {
	t.Parallel()
	seed := 0
	n := 1
	payload, err := BuildSubmitPayload("minimax-h3-8s", relaycommon.TaskSubmitReq{
		Prompt:          "character steps through neon doorway",
		Seconds:         "8",
		Resolution:      "1080p",
		AspectRatio:     "16:9",
		StartFrame:      "https://example.com/first.png",
		EndFrame:        "https://example.com/last.png",
		ReferenceImages: []string{"https://example.com/ref.png"},
		ReferenceVideos: []string{"https://example.com/motion.mp4"},
		Audios:          []string{"https://example.com/voice.mp3"},
		Seed:            &seed,
		N:               &n,
		Metadata:        map[string]interface{}{"generate_audio": true},
	})
	require.NoError(t, err)

	std, ok := payload.(standardVideoPayload)
	require.True(t, ok)
	require.Equal(t, "minimax-h3-8s", std.Model)
	require.Equal(t, "8", std.Seconds)
	require.Equal(t, 8, std.Duration)
	require.Equal(t, "1080p", std.Resolution)
	require.Equal(t, "16:9", std.AspectRatio)
	require.Equal(t, "https://example.com/first.png", std.FirstFrameURL)
	require.Equal(t, "https://example.com/last.png", std.LastFrameURL)
	require.Equal(t, []string{"https://example.com/ref.png"}, std.ReferenceImages)
	require.Equal(t, []string{"https://example.com/motion.mp4"}, std.ReferenceVideos)
	require.Equal(t, []string{"https://example.com/voice.mp3"}, std.ReferenceAudios)
	require.NotNil(t, std.Seed)
	require.Zero(t, *std.Seed)
	require.NotNil(t, std.GenerateAudio)
	require.True(t, *std.GenerateAudio)
}

func TestDoResponseExtractsUpstreamIDAndReturnsPublicTaskID(t *testing.T) {
	t.Parallel()
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/videos", nil)

	adaptor := &TaskAdaptor{}
	resp := &http.Response{
		StatusCode: http.StatusOK,
		Body:       io.NopCloser(strings.NewReader(`{"id":"vid_upstream_123","status":"queued"}`)),
	}
	info := &relaycommon.RelayInfo{
		OriginModelName: "wan3.0-video",
		TaskRelayInfo:   &relaycommon.TaskRelayInfo{PublicTaskID: "task_public_abc"},
	}

	taskID, rawBody, taskErr := adaptor.DoResponse(ctx, resp, info)
	require.Nil(t, taskErr)
	require.Equal(t, "vid_upstream_123", taskID)
	require.NotEmpty(t, rawBody)

	var clientResp dto.OpenAIVideo
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &clientResp))
	require.Equal(t, "task_public_abc", clientResp.ID)
	require.Equal(t, "wan3.0-video", clientResp.Model)
}

func TestFetchTaskUsesNormalizedPollURL(t *testing.T) {
	t.Parallel()
	var gotPath string
	var gotAuth string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		gotAuth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"vid_1","status":"completed","url":"https://cdn.example.com/out.mp4"}`))
	}))
	defer server.Close()

	adaptor := &TaskAdaptor{}
	resp, err := adaptor.FetchTask(server.URL+"/v1", "sk-demo", map[string]any{"task_id": "vid_1"}, "")
	require.NoError(t, err)
	defer resp.Body.Close()

	require.Equal(t, "/v1/videos/vid_1", gotPath)
	require.Equal(t, "Bearer sk-demo", gotAuth)
}

func TestParseTaskResultHandlesStatusesAndNestedURLs(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}

	queued, err := adaptor.ParseTaskResult([]byte(`{"id":"v1","status":"queued","progress":0}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusQueued, queued.Status)

	running, err := adaptor.ParseTaskResult([]byte(`{"id":"v1","status":"in_progress","progress":45}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusInProgress, running.Status)
	require.Equal(t, "45%", running.Progress)

	completed, err := adaptor.ParseTaskResult([]byte(`{"id":"v1","status":"completed","content":{"video_url":"https://cdn.example.com/final.mp4"}}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusSuccess, completed.Status)
	require.Equal(t, "https://cdn.example.com/final.mp4", completed.Url)

	failed, err := adaptor.ParseTaskResult([]byte(`{"id":"v1","status":"failed","error":{"code":"content_policy","message":"blocked by policy"}}`))
	require.NoError(t, err)
	require.Equal(t, model.TaskStatusFailure, failed.Status)
	require.Equal(t, "blocked by policy", failed.Reason)
}

func TestConvertToOpenAIVideoPropagatesURLAndError(t *testing.T) {
	t.Parallel()
	adaptor := &TaskAdaptor{}

	okBytes, err := adaptor.ConvertToOpenAIVideo(&model.Task{
		TaskID: "task_pub_1",
		Status: model.TaskStatusSuccess,
		Properties: model.Properties{
			OriginModelName: "seedance2.5-720s",
		},
		Data: []byte(`{"id":"vid_1","status":"completed","seconds":"10","size":"16:9","url":"https://cdn.example.com/clip.mp4"}`),
	})
	require.NoError(t, err)
	var okVideo dto.OpenAIVideo
	require.NoError(t, common.Unmarshal(okBytes, &okVideo))
	require.Equal(t, "task_pub_1", okVideo.ID)
	require.Equal(t, "10", okVideo.Seconds)
	require.Equal(t, "https://cdn.example.com/clip.mp4", okVideo.Metadata["url"])
}
