package wanyou

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/dto"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func testImageContext(path string) *gin.Context {
	gin.SetMode(gin.TestMode)
	ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
	ctx.Request = httptest.NewRequest(http.MethodPost, path, nil)
	ctx.Request.Header.Set("Content-Type", "application/json")
	return ctx
}

func testImageInfo(baseURL, model string, mode int) *relaycommon.RelayInfo {
	return &relaycommon.RelayInfo{
		RelayMode: mode,
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelBaseUrl:    baseURL,
			UpstreamModelName: model,
		},
	}
}

func TestGetRequestURLNormalizesOptionalV1Suffix(t *testing.T) {
	t.Parallel()
	adaptor := &Adaptor{}

	url1, err := adaptor.GetRequestURL(testImageInfo("https://lxmone.xyz", "gpt-image-2", relayconstant.RelayModeImagesGenerations))
	require.NoError(t, err)
	require.Equal(t, "https://lxmone.xyz/v1/images/generations", url1)

	url2, err := adaptor.GetRequestURL(testImageInfo("https://lxmone.xyz/v1/", "gpt-image-2", relayconstant.RelayModeImagesGenerations))
	require.NoError(t, err)
	require.Equal(t, "https://lxmone.xyz/v1/images/generations", url2)

	editURL, err := adaptor.GetRequestURL(testImageInfo("https://lxmone.xyz/v1", "seedream-5.0-pro", relayconstant.RelayModeImagesEdits))
	require.NoError(t, err)
	require.Equal(t, "https://lxmone.xyz/v1/images/edits", editURL)
}

func TestConvertImageRequestSupportsFutureCatalogModelsAndReferences(t *testing.T) {
	t.Parallel()
	n := uint(1)
	req := dto.ImageRequest{
		Model:          "seedream-5.0-pro",
		Prompt:         "studio product shot on matte slate",
		N:              &n,
		Size:           "1536x1024",
		Quality:        "high",
		ResponseFormat: "url",
		Images: []dto.ImageURLReference{
			{ImageURL: "https://example.com/product.png"},
		},
		Extra: map[string]json.RawMessage{
			"aspect_ratio": json.RawMessage(`"3:2"`),
			"resolution":   json.RawMessage(`"2K"`),
		},
	}

	converted, err := (&Adaptor{}).ConvertImageRequest(
		testImageContext("/v1/images/generations"),
		testImageInfo("https://lxmone.xyz", "seedream-5.5-future", relayconstant.RelayModeImagesGenerations),
		req,
	)
	require.NoError(t, err)

	payload, ok := converted.(imagePayload)
	require.True(t, ok)
	require.Equal(t, "seedream-5.5-future", payload.Model)
	require.Equal(t, "studio product shot on matte slate", payload.Prompt)
	require.Equal(t, "1536x1024", payload.Size)
	require.Equal(t, "3:2", payload.AspectRatio)
	require.Equal(t, "2K", payload.Resolution)
	require.Equal(t, []string{"https://example.com/product.png"}, payload.Image)
	require.Equal(t, []string{"https://example.com/product.png"}, payload.Images)
}

func TestConvertImageRequestValidatesRequiredFields(t *testing.T) {
	t.Parallel()
	adaptor := &Adaptor{}

	_, err := adaptor.ConvertImageRequest(
		testImageContext("/v1/images/generations"),
		testImageInfo("https://lxmone.xyz", "gpt-image-2", relayconstant.RelayModeImagesGenerations),
		dto.ImageRequest{Model: "gpt-image-2", Prompt: "   "},
	)
	require.ErrorContains(t, err, "prompt is required")

	_, err = adaptor.ConvertImageRequest(
		testImageContext("/v1/images/edits"),
		testImageInfo("https://lxmone.xyz", "seedream-5.0-pro", relayconstant.RelayModeImagesEdits),
		dto.ImageRequest{Model: "seedream-5.0-pro", Prompt: "replace background"},
	)
	require.ErrorContains(t, err, "at least one reference image")

	_, err = adaptor.ConvertImageRequest(
		testImageContext("/v1/images/generations"),
		testImageInfo("https://lxmone.xyz", "gpt-image-2", relayconstant.RelayModeImagesGenerations),
		dto.ImageRequest{Model: "gpt-image-2", Prompt: "test", ResponseFormat: "webp"},
	)
	require.ErrorContains(t, err, "response_format")
}
