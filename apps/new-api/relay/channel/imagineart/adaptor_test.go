package imagineart

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func init() {
	gin.SetMode(gin.TestMode)
	service.InitHttpClient()
}

func testContext() (*gin.Context, *httptest.ResponseRecorder) {
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/images/generations", nil)
	return ctx, recorder
}

func testInfo(baseURL, model string, mode int) *relaycommon.RelayInfo {
	return &relaycommon.RelayInfo{
		RelayMode: mode,
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelBaseUrl:    baseURL,
			UpstreamModelName: model,
			ApiKey:            "test-key",
		},
	}
}

func convert(t *testing.T, model string, mode int, request dto.ImageRequest) (submitPayload, error) {
	t.Helper()
	ctx, _ := testContext()
	converted, err := (&Adaptor{}).ConvertImageRequest(ctx, testInfo("", model, mode), request)
	if err != nil {
		return submitPayload{}, err
	}
	payload, ok := converted.(submitPayload)
	require.True(t, ok)
	return payload, nil
}

func TestGetRequestURLNormalizesOptionalV1Suffix(t *testing.T) {
	t.Parallel()
	adaptor := &Adaptor{}
	for base, want := range map[string]string{
		"":                            "https://api.imagine.art/v1/image/generate",
		"https://api.imagine.art":     "https://api.imagine.art/v1/image/generate",
		"https://api.imagine.art/v1":  "https://api.imagine.art/v1/image/generate",
		"https://api.imagine.art/v1/": "https://api.imagine.art/v1/image/generate",
	} {
		got, err := adaptor.GetRequestURL(testInfo(base, "imagineart-2.0", relayconstant.RelayModeImagesGenerations))
		require.NoError(t, err)
		require.Equal(t, want, got)
	}
	_, err := adaptor.GetRequestURL(testInfo("", "imagineart-2.0", relayconstant.RelayModeChatCompletions))
	require.ErrorContains(t, err, "image generation and edits only")
}

func TestConvertImageRequestMapsPixelSizeToClosestRatio(t *testing.T) {
	t.Parallel()
	payload, err := convert(t, "imagineart-2.0", relayconstant.RelayModeImagesGenerations, dto.ImageRequest{
		Model:  "imagineart-2.0",
		Prompt: "a storyboard still of a lighthouse at dusk",
		Size:   "1792x1024",
	})
	require.NoError(t, err)
	require.Equal(t, "imagineart-2.0", payload.Model)
	require.Equal(t, "16:9", payload.Input["aspect_ratio"])
	require.NotContains(t, payload.Input, "resolution")
	require.NotContains(t, payload.Input, "image_urls")
}

func TestConvertImageRequestEditModelTakesReferences(t *testing.T) {
	t.Parallel()
	payload, err := convert(t, "imagineart-2.0-edit", relayconstant.RelayModeImagesEdits, dto.ImageRequest{
		Model:  "imagineart-2.0-edit",
		Prompt: "same character, winter coat",
		Size:   "3:4",
		Images: []dto.ImageURLReference{{ImageURL: "https://example.com/character.png"}},
	})
	require.NoError(t, err)
	require.Equal(t, []string{"https://example.com/character.png"}, payload.Input["image_urls"])
	require.Equal(t, "3:4", payload.Input["aspect_ratio"])

	_, err = convert(t, "imagineart-2.0-edit", relayconstant.RelayModeImagesGenerations, dto.ImageRequest{
		Model: "imagineart-2.0-edit", Prompt: "no reference",
	})
	require.ErrorContains(t, err, "image_urls is required")

	_, err = convert(t, "imagineart-2.0", relayconstant.RelayModeImagesGenerations, dto.ImageRequest{
		Model:  "imagineart-2.0",
		Prompt: "with reference",
		Images: []dto.ImageURLReference{{ImageURL: "https://example.com/character.png"}},
	})
	require.ErrorContains(t, err, "reference images are not supported")

	_, err = convert(t, "imagineart-2.0-edit", relayconstant.RelayModeImagesEdits, dto.ImageRequest{
		Model:  "imagineart-2.0-edit",
		Prompt: "local reference",
		Images: []dto.ImageURLReference{{ImageURL: "http://example.com/character.png"}},
	})
	require.ErrorContains(t, err, "public https URL")
}

func TestConvertImageRequestStyleOnlyOn15Models(t *testing.T) {
	t.Parallel()
	payload, err := convert(t, "imagineart-1.5-pro", relayconstant.RelayModeImagesGenerations, dto.ImageRequest{
		Model:  "imagineart-1.5-pro",
		Prompt: "grainy street photo",
		Extra:  map[string]json.RawMessage{"style": json.RawMessage(`"kodak"`), "aspect_ratio": json.RawMessage(`"3:2"`)},
	})
	require.NoError(t, err)
	require.Equal(t, "kodak", payload.Input["style"])

	_, err = convert(t, "imagineart-2.0", relayconstant.RelayModeImagesGenerations, dto.ImageRequest{
		Model: "imagineart-2.0", Prompt: "styled",
		Extra: map[string]json.RawMessage{"style": json.RawMessage(`"kodak"`)},
	})
	require.ErrorContains(t, err, "style is only supported")

	_, err = convert(t, "imagineart-1.5", relayconstant.RelayModeImagesGenerations, dto.ImageRequest{
		Model: "imagineart-1.5", Prompt: "styled",
		Extra: map[string]json.RawMessage{"style": json.RawMessage(`"watercolor"`)},
	})
	require.ErrorContains(t, err, "unsupported style")
}

func TestConvertImageRequestRejectsUnsupportedFieldsExplicitly(t *testing.T) {
	t.Parallel()
	n := uint(2)
	cases := []dto.ImageRequest{
		{Model: "imagineart-2.0", Prompt: "x", N: &n},
		{Model: "imagineart-2.0", Prompt: "x", ResponseFormat: "b64_json"},
		{Model: "imagineart-2.0", Prompt: "x", Quality: "high"},
		{Model: "imagineart-2.0", Prompt: "x", Size: "7:5"},
		{Model: "imagineart-2.0", Prompt: " "},
	}
	for _, request := range cases {
		_, err := convert(t, "imagineart-2.0", relayconstant.RelayModeImagesGenerations, request)
		require.Error(t, err, "request %+v", request)
	}
}

func TestConvertImageRequestForwardsCatalogModelOutsideCuratedSet(t *testing.T) {
	t.Parallel()
	payload, err := convert(t, "gpt-image-2.6-flare", relayconstant.RelayModeImagesGenerations, dto.ImageRequest{
		Model:  "gpt-image-2.6-flare",
		Prompt: "product shot",
		Size:   "2K",
		Extra:  map[string]json.RawMessage{"aspect_ratio": json.RawMessage(`"4:5"`)},
	})
	require.NoError(t, err)
	require.Equal(t, "gpt-image-2.6-flare", payload.Model)
	require.Equal(t, "4:5", payload.Input["aspect_ratio"])
	require.Equal(t, "2K", payload.Input["resolution"])
}

// upstreamStub serves the submit and status endpoints with scripted replies.
type upstreamStub struct {
	submitStatus int
	submitBody   string
	pollBodies   []string
	pollStatuses []int
	// pollHijackFirst drops the first poll connection without a reply,
	// simulating a transient transport error.
	pollHijackFirst bool
	polls           atomic.Int32
	lastAuth        atomic.Value
	lastSubmit      atomic.Value
}

func (s *upstreamStub) server(t *testing.T) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.lastAuth.Store(r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/image/generate":
			body, _ := io.ReadAll(r.Body)
			s.lastSubmit.Store(string(body))
			if s.submitStatus != 0 {
				w.WriteHeader(s.submitStatus)
			}
			_, _ = w.Write([]byte(s.submitBody))
		case r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/v1/generations/"):
			index := int(s.polls.Add(1)) - 1
			if s.pollHijackFirst && index == 0 {
				if hijacker, ok := w.(http.Hijacker); ok {
					conn, _, hijackErr := hijacker.Hijack()
					if hijackErr == nil {
						_ = conn.Close()
						return
					}
				}
			}
			if index >= len(s.pollBodies) {
				index = len(s.pollBodies) - 1
			}
			if index < len(s.pollStatuses) && s.pollStatuses[index] != 0 {
				w.WriteHeader(s.pollStatuses[index])
			}
			_, _ = w.Write([]byte(s.pollBodies[index]))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
}

func runImageRequest(t *testing.T, stub *upstreamStub) (*httptest.ResponseRecorder, error) {
	t.Helper()
	server := stub.server(t)
	defer server.Close()
	previous := pollInterval
	pollInterval = time.Millisecond
	defer func() { pollInterval = previous }()

	ctx, recorder := testContext()
	info := testInfo(server.URL, "imagineart-2.0", relayconstant.RelayModeImagesGenerations)
	adaptor := &Adaptor{}
	converted, err := adaptor.ConvertImageRequest(ctx, info, dto.ImageRequest{
		Model: "imagineart-2.0", Prompt: "a lighthouse", Size: "16:9",
	})
	require.NoError(t, err)
	body, err := common.Marshal(converted)
	require.NoError(t, err)
	respAny, err := adaptor.DoRequest(ctx, info, strings.NewReader(string(body)))
	if err != nil {
		return recorder, err
	}
	resp, ok := respAny.(*http.Response)
	require.True(t, ok)
	_, apiErr := adaptor.DoResponse(ctx, resp, info)
	if apiErr != nil {
		return recorder, apiErr
	}
	return recorder, nil
}

func TestDoRequestPollsUntilCompleted(t *testing.T) {
	stub := &upstreamStub{
		submitBody: `{"status":"success","data":{"id":"gen_1","status":"processing"}}`,
		pollBodies: []string{
			`{"status":"success","data":{"id":"gen_1","status":"processing"}}`,
			`{"status":"success","data":{"id":"gen_1","status":"completed","images":[{"url":"https://cdn.example.com/a.png"}]}}`,
		},
	}
	recorder, err := runImageRequest(t, stub)
	require.NoError(t, err)
	require.Equal(t, http.StatusOK, recorder.Code)
	require.Contains(t, recorder.Body.String(), "https://cdn.example.com/a.png")
	require.Equal(t, "Bearer test-key", stub.lastAuth.Load())
	require.Contains(t, stub.lastSubmit.Load(), `"model":"imagineart-2.0"`)
	require.Contains(t, stub.lastSubmit.Load(), `"aspect_ratio":"16:9"`)
}

func TestDoRequestKeepsPollingAfterTransientPollFailure(t *testing.T) {
	stub := &upstreamStub{
		submitBody:   `{"status":"success","data":{"id":"gen_2","status":"queued"}}`,
		pollStatuses: []int{http.StatusTooManyRequests, http.StatusOK},
		pollBodies: []string{
			`{"status":"error","message":"slow down"}`,
			`{"status":"success","data":{"id":"gen_2","status":"completed","images":[{"url":"https://cdn.example.com/b.png"}]}}`,
		},
	}
	recorder, err := runImageRequest(t, stub)
	require.NoError(t, err)
	require.Contains(t, recorder.Body.String(), "https://cdn.example.com/b.png")
}

func TestDoResponseSurfacesFailedGeneration(t *testing.T) {
	stub := &upstreamStub{
		submitBody: `{"status":"success","data":{"id":"gen_3","status":"processing"}}`,
		pollBodies: []string{
			`{"status":"success","data":{"id":"gen_3","status":"failed","message":"content rejected"}}`,
		},
	}
	_, err := runImageRequest(t, stub)
	require.ErrorContains(t, err, "content rejected")
}

func TestDoResponseSurfacesSubmitErrorVerbatim(t *testing.T) {
	stub := &upstreamStub{
		submitStatus: http.StatusUnauthorized,
		submitBody:   `{"status":"error","message":"invalid api key"}`,
	}
	_, err := runImageRequest(t, stub)
	require.ErrorContains(t, err, "invalid api key")
}

func TestDoRequestKeepsPollingAfterPollTransportError(t *testing.T) {
	stub := &upstreamStub{
		submitBody:      `{"status":"success","data":{"id":"gen_4","status":"queued"}}`,
		pollHijackFirst: true,
		pollBodies: []string{
			`{"status":"success","data":{"id":"gen_4","status":"completed","images":[{"url":"https://cdn.example.com/c.png"}]}}`,
		},
	}
	recorder, err := runImageRequest(t, stub)
	require.NoError(t, err)
	require.Contains(t, recorder.Body.String(), "https://cdn.example.com/c.png")
}

// doRequestOnly runs submit+poll without DoResponse, the way ImageHelper
// sees the synthesized response status.
func doRequestOnly(t *testing.T, stub *upstreamStub) *http.Response {
	t.Helper()
	server := stub.server(t)
	defer server.Close()
	previous := pollInterval
	pollInterval = time.Millisecond
	defer func() { pollInterval = previous }()

	ctx, _ := testContext()
	info := testInfo(server.URL, "imagineart-2.0", relayconstant.RelayModeImagesGenerations)
	respAny, err := (&Adaptor{}).DoRequest(ctx, info, strings.NewReader(`{"model":"imagineart-2.0","input":{"prompt":"x"}}`))
	require.NoError(t, err)
	resp, ok := respAny.(*http.Response)
	require.True(t, ok)
	return resp
}

func TestDoRequestPollTimeoutIs504NotRetryable500(t *testing.T) {
	previous := pollTimeout
	pollTimeout = time.Millisecond
	defer func() { pollTimeout = previous }()
	stub := &upstreamStub{
		submitBody: `{"status":"success","data":{"id":"gen_5","status":"processing"}}`,
		pollBodies: []string{`{"status":"success","data":{"id":"gen_5","status":"processing"}}`},
	}
	resp := doRequestOnly(t, stub)
	defer resp.Body.Close()
	require.Equal(t, http.StatusGatewayTimeout, resp.StatusCode)
	body, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	require.Contains(t, string(body), "still running")
}

func TestDoRequestSubmit5xxWithoutIDIs504But503StaysRetryable(t *testing.T) {
	resp := doRequestOnly(t, &upstreamStub{
		submitStatus: http.StatusInternalServerError,
		submitBody:   `{"status":"error","message":"boom"}`,
	})
	defer resp.Body.Close()
	require.Equal(t, http.StatusGatewayTimeout, resp.StatusCode)

	resp = doRequestOnly(t, &upstreamStub{
		submitStatus: http.StatusServiceUnavailable,
		submitBody:   `{"status":"error","message":"not accepted, try again"}`,
	})
	defer resp.Body.Close()
	require.Equal(t, http.StatusServiceUnavailable, resp.StatusCode)
}
