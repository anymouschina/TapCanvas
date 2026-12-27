package haryai

import (
	"bytes"
	"encoding/json"
	"mime"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

const pngDataURL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

func testContext() *gin.Context {
	gin.SetMode(gin.TestMode)
	ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/images/generations", nil)
	ctx.Request.Header.Set("Content-Type", "application/json")
	return ctx
}

func testInfo(modelName string, mode int) *relaycommon.RelayInfo {
	return &relaycommon.RelayInfo{
		RelayMode: mode,
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelBaseUrl:    "https://api.haryai.com/v1/",
			UpstreamModelName: modelName,
		},
	}
}

func convert(t *testing.T, modelName, body string) (string, error) {
	t.Helper()
	var request dto.ImageRequest
	require.NoError(t, common.Unmarshal([]byte(body), &request))
	converted, err := (&Adaptor{}).ConvertImageRequest(testContext(), testInfo(modelName, relayconstant.RelayModeImagesGenerations), request)
	if err != nil {
		return "", err
	}
	data, err := common.Marshal(converted)
	require.NoError(t, err)
	return string(data), nil
}

func TestConvertImageRequestSizes(t *testing.T) {
	cases := []struct{ name, model, body, want string }{
		{
			"Seedream reads references from JSON", "dola-seedream-5-5-261028",
			`{"model":"x","prompt":"tea","size":"1.5K","n":1,"response_format":"url","user":"7","images":[{"image_url":"https://example.com/a.png"}]}`,
			`{"model":"dola-seedream-5-5-261028","prompt":"tea","n":1,"size":"1.5K","response_format":"url","image":["https://example.com/a.png"]}`,
		},
		{
			"Seedream gets pixels for the canvas ratio", "dola-seedream-5-5-261028",
			`{"model":"x","prompt":"tea","size":"16:9","imageSize":"2K"}`,
			`{"model":"dola-seedream-5-5-261028","prompt":"tea","size":"2720x1536"}`,
		},
		{
			"Nano Banana takes the ratio and the tier", "gemini-nano-banana-3",
			`{"model":"x","prompt":"tea","size":"16:9","resolution":"2k","response_format":"url"}`,
			`{"model":"gemini-nano-banana-3","prompt":"tea","aspect_ratio":"16:9","image_size":"2K","response_format":"url"}`,
		},
		{
			"GPT-Image gets pixels and no response_format", "gpt-image-2.6-flare",
			`{"model":"x","prompt":"tea","size":"1:1","imageSize":"1K","quality":"low","response_format":"url"}`,
			`{"model":"gpt-image-2.6-flare","prompt":"tea","size":"1024x1024","quality":"low"}`,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := convert(t, tc.model, tc.body)
			require.NoError(t, err)
			require.JSONEq(t, tc.want, got)
		})
	}
}

func TestConvertImageRequestRejects(t *testing.T) {
	cases := []struct{ name, model, body, want string }{
		{"no prompt", "gemini-nano-banana-3", `{"model":"x","prompt":" "}`, "prompt is required"},
		{"a ratio without a tier", "gpt-image-2.6-flare", `{"model":"x","prompt":"tea","size":"16:9"}`, "needs a size tier"},
		{"a tier without a ratio for a pixel model", "gpt-image-2.6-flare", `{"model":"x","prompt":"tea","imageSize":"2K"}`, "needs an aspect ratio"},
		{"a file id", "gemini-nano-banana-3", `{"model":"x","prompt":"tea","images":[{"file_id":"f"}]}`, "image_url"},
		{"a JSON mask", "gpt-image-2.6-flare", `{"model":"x","prompt":"tea","mask":{"image_url":"https://example.com/m.png"}}`, "multipart"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := convert(t, tc.model, tc.body)
			require.ErrorContains(t, err, tc.want)
		})
	}
}

func TestJSONReferencesBecomeAnEditsUpload(t *testing.T) {
	for modelName, fieldName := range map[string]string{"gemini-nano-banana-3": "image", "gpt-image-2.6-sunburst": "image[]"} {
		t.Run(modelName, func(t *testing.T) {
			adaptor := &Adaptor{}
			info := testInfo(modelName, relayconstant.RelayModeImagesGenerations)
			info.ApiKey = "sk-test"
			refs, err := json.Marshal([]string{pngDataURL, pngDataURL})
			require.NoError(t, err)

			converted, err := adaptor.ConvertImageRequest(testContext(), info, dto.ImageRequest{
				Model: "x", Prompt: "make it red", Size: "1024x1024", Image: refs,
			})
			require.NoError(t, err)

			url, err := adaptor.GetRequestURL(info)
			require.NoError(t, err)
			require.Equal(t, "https://api.haryai.com/v1/images/edits", url)

			header := http.Header{}
			require.NoError(t, adaptor.SetupRequestHeader(testContext(), &header, info))
			require.Equal(t, "Bearer sk-test", header.Get("Authorization"))
			_, params, err := mime.ParseMediaType(header.Get("Content-Type"))
			require.NoError(t, err)
			form, err := multipart.NewReader(converted.(*bytes.Buffer), params["boundary"]).ReadForm(1 << 20)
			require.NoError(t, err)
			require.Equal(t, []string{modelName}, form.Value["model"])
			require.Equal(t, []string{"1024x1024"}, form.Value["size"])
			require.Len(t, form.File[fieldName], 2)
			require.Equal(t, "image/png", form.File[fieldName][0].Header.Get("Content-Type"))
		})
	}
}

func TestGetRequestURL(t *testing.T) {
	url, err := (&Adaptor{}).GetRequestURL(testInfo("gemini-nano-banana-3", relayconstant.RelayModeImagesGenerations))
	require.NoError(t, err)
	require.Equal(t, "https://api.haryai.com/v1/images/generations", url)

	_, err = (&Adaptor{}).GetRequestURL(testInfo("gemini-nano-banana-3", relayconstant.RelayModeEmbeddings))
	require.ErrorContains(t, err, "image generation and edits only")
}
