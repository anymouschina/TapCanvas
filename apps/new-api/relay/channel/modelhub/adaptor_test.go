package modelhub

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

func init() {
	gin.SetMode(gin.TestMode)
}

func testImageContext(path string) *gin.Context {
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
			ApiKey:            "pk_test_key",
		},
	}
}

func TestGetRequestURLNormalizesOptionalV1Suffix(t *testing.T) {
	t.Parallel()
	adaptor := &Adaptor{}

	urlDefault, err := adaptor.GetRequestURL(testImageInfo("", "seedream-5.5", relayconstant.RelayModeImagesGenerations))
	require.NoError(t, err)
	require.Equal(t, "https://modelhub.cc/v1/images/generations", urlDefault)

	urlV1, err := adaptor.GetRequestURL(testImageInfo("https://modelhub.cc/v1/", "gpt-image-2.6-flare", relayconstant.RelayModeImagesGenerations))
	require.NoError(t, err)
	require.Equal(t, "https://modelhub.cc/v1/images/generations", urlV1)

	urlCompositions, err := adaptor.GetRequestURL(testImageInfo("https://api.modelhub.cc/v1", "nano-banana-3", relayconstant.RelayModeImagesEdits))
	require.NoError(t, err)
	require.Equal(t, "https://api.modelhub.cc/v1/images/compositions", urlCompositions)
}

func TestSetupRequestHeaderSetsAuthAndUserAgent(t *testing.T) {
	t.Parallel()
	adaptor := &Adaptor{}
	header := http.Header{}
	err := adaptor.SetupRequestHeader(
		testImageContext("/v1/images/generations"),
		&header,
		testImageInfo("https://modelhub.cc", "seedream-5.5", relayconstant.RelayModeImagesGenerations),
	)
	require.NoError(t, err)
	require.Equal(t, "Bearer pk_test_key", header.Get("Authorization"))
	require.Equal(t, userAgent, header.Get("User-Agent"))
}

func TestConvertImageRequestMapsVerifiedFieldsAndRoutesReferencesToCompositions(t *testing.T) {
	t.Parallel()
	n := uint(2)
	req := dto.ImageRequest{
		Model:          "seedream-5.5",
		Prompt:         "minimalist ceramic bottle on warm marble counter",
		N:              &n,
		Size:           "1536x1024",
		Quality:        "high",
		ResponseFormat: "url",
		Images: []dto.ImageURLReference{
			{ImageURL: "https://example.com/product.png"},
		},
		Extra: map[string]json.RawMessage{
			"resolution": json.RawMessage(`"2K"`),
		},
	}

	adaptor := &Adaptor{}
	info := testImageInfo("https://modelhub.cc", "seedream-5.5-future", relayconstant.RelayModeImagesGenerations)
	converted, err := adaptor.ConvertImageRequest(
		testImageContext("/v1/images/generations"),
		info,
		req,
	)
	require.NoError(t, err)
	require.Equal(t, relayconstant.RelayModeImagesGenerations, info.RelayMode)

	payload, ok := converted.(imagePayload)
	require.True(t, ok)
	require.Equal(t, "seedream-5.5-future", payload.Model)
	require.Equal(t, "minimalist ceramic bottle on warm marble counter", payload.Prompt)
	require.Equal(t, "3:2", payload.Ratio)
	require.Equal(t, "2k", payload.Resolution)
	require.NotNil(t, payload.ImageCount)
	require.Equal(t, uint(2), *payload.ImageCount)
	require.Equal(t, "high", payload.Quality)
	require.Equal(t, "url", payload.ResponseFormat)
	require.Equal(t, []string{"https://example.com/product.png"}, payload.Images)

	requestURL, err := adaptor.GetRequestURL(info)
	require.NoError(t, err)
	require.Equal(t, "https://modelhub.cc/v1/images/compositions", requestURL)
}

func TestConvertImageRequestMapsTierSizeWithoutReferences(t *testing.T) {
	t.Parallel()
	req := dto.ImageRequest{
		Model:  "gpt-image-2.6-flare",
		Prompt: "studio lighting portrait",
		Size:   "2K",
		Extra: map[string]json.RawMessage{
			"ratio":        json.RawMessage(`"16:9"`),
			"detail_level": json.RawMessage(`"xhigh"`),
		},
	}

	info := testImageInfo("https://modelhub.cc", "gpt-image-2.6-flare", relayconstant.RelayModeImagesGenerations)
	converted, err := (&Adaptor{}).ConvertImageRequest(
		testImageContext("/v1/images/generations"),
		info,
		req,
	)
	require.NoError(t, err)
	require.Equal(t, relayconstant.RelayModeImagesGenerations, info.RelayMode)

	payload, ok := converted.(imagePayload)
	require.True(t, ok)
	require.Equal(t, "16:9", payload.Ratio)
	require.Equal(t, "2k", payload.Resolution)
	require.Equal(t, "xhigh", payload.Quality)
	require.Empty(t, payload.Images)
}

func TestConvertImageRequestValidatesRequiredFields(t *testing.T) {
	t.Parallel()
	adaptor := &Adaptor{}

	_, err := adaptor.ConvertImageRequest(
		testImageContext("/v1/images/generations"),
		testImageInfo("https://modelhub.cc", "gpt-image-2", relayconstant.RelayModeImagesGenerations),
		dto.ImageRequest{Model: "gpt-image-2", Prompt: "   "},
	)
	require.ErrorContains(t, err, "prompt is required")

	_, err = adaptor.ConvertImageRequest(
		testImageContext("/v1/images/edits"),
		testImageInfo("https://modelhub.cc", "seedream-5.5", relayconstant.RelayModeImagesEdits),
		dto.ImageRequest{Model: "seedream-5.5", Prompt: "swap background"},
	)
	require.ErrorContains(t, err, "at least one reference image")

	_, err = adaptor.ConvertImageRequest(
		testImageContext("/v1/images/generations"),
		testImageInfo("https://modelhub.cc", "gpt-image-2", relayconstant.RelayModeImagesGenerations),
		dto.ImageRequest{Model: "gpt-image-2", Prompt: "test", ResponseFormat: "webp"},
	)
	require.ErrorContains(t, err, "response_format")

	_, err = adaptor.ConvertImageRequest(
		testImageContext("/v1/images/edits"),
		testImageInfo("https://modelhub.cc", "seedream-5.5", relayconstant.RelayModeImagesEdits),
		dto.ImageRequest{
			Model:  "seedream-5.5",
			Prompt: "swap background",
			Images: []dto.ImageURLReference{{FileID: "file_123"}},
		},
	)
	require.ErrorContains(t, err, "image_url rather than file_id")
}
