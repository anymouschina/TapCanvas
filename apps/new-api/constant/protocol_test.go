package constant

import (
	"slices"
	"strconv"
	"testing"
)

func TestProtocolRegistryHasUniqueResolvableDefinitions(t *testing.T) {
	definitions := ListProtocolDefinitions()
	if len(definitions) < 20 {
		t.Fatalf("expected a complete protocol catalog, got %d definitions", len(definitions))
	}

	seen := make(map[string]struct{}, len(definitions))
	for _, definition := range definitions {
		if _, exists := seen[definition.ID]; exists {
			t.Fatalf("duplicate protocol id %q", definition.ID)
		}
		seen[definition.ID] = struct{}{}

		resolved, ok := GetProtocolDefinition(definition.ID)
		if !ok {
			t.Fatalf("protocol %q is listed but cannot be resolved", definition.ID)
		}
		if resolved.Transport == ProtocolTransportRelay && resolved.APIType < 0 {
			t.Fatalf("relay protocol %q has invalid api type %d", definition.ID, resolved.APIType)
		}
		if resolved.Transport == ProtocolTransportTask && resolved.TaskPlatform == "" {
			t.Fatalf("task protocol %q has no task platform", definition.ID)
		}
		if resolved.Transport == ProtocolTransportTask {
			if _, err := strconv.Atoi(string(resolved.TaskPlatform)); err == nil {
				t.Fatalf(
					"task protocol %q still couples its adaptor key to numeric channel type %q",
					definition.ID,
					resolved.TaskPlatform,
				)
			}
		}
	}
}

func TestLlubanChannelUsesOpenAICompatibleProtocol(t *testing.T) {
	if got := ChannelBaseURLs[ChannelTypeLluban]; got != "https://tt-api.lluban.com" {
		t.Fatalf("unexpected lluban base URL %q", got)
	}
	definition, ok := GetProtocolDefinition(ProtocolOpenAI)
	if !ok {
		t.Fatal("openai protocol missing")
	}
	if !slices.Contains(definition.RecommendedChannelTypes, ChannelTypeLluban) {
		t.Fatal("lluban channel must bind to the OpenAI-compatible protocol")
	}
}

func TestAgnesProtocolsRegistration(t *testing.T) {
	if got := ChannelBaseURLs[ChannelTypeAgnes]; got != "https://api.agnes-ai.cn" {
		t.Fatalf("unexpected Agnes base URL %q", got)
	}

	imageProtocol, ok := GetProtocolDefinition(ProtocolAgnes)
	if !ok || imageProtocol.APIType != APITypeAgnes || imageProtocol.Transport != ProtocolTransportRelay {
		t.Fatalf("unexpected Agnes image protocol: %+v, %v", imageProtocol, ok)
	}
	videoProtocol, ok := GetProtocolDefinition(ProtocolTaskAgnes)
	if !ok || videoProtocol.TaskPlatform != TaskPlatformAgnes || videoProtocol.Transport != ProtocolTransportTask {
		t.Fatalf("unexpected Agnes video protocol: %+v, %v", videoProtocol, ok)
	}
}

func TestWanYouProtocolsRegistration(t *testing.T) {
	if got := ChannelBaseURLs[ChannelTypeWanYou]; got != "https://lxmone.xyz" {
		t.Fatalf("unexpected WanYou base URL %q", got)
	}
	if got := GetChannelTypeName(ChannelTypeWanYou); got != "WanYou API" {
		t.Fatalf("unexpected WanYou channel name %q", got)
	}

	imageProtocol, ok := GetProtocolDefinition(ProtocolWanYou)
	if !ok || imageProtocol.APIType != APITypeWanYou || imageProtocol.Transport != ProtocolTransportRelay {
		t.Fatalf("unexpected WanYou image protocol: %+v, %v", imageProtocol, ok)
	}
	videoProtocol, ok := GetProtocolDefinition(ProtocolTaskWanYou)
	if !ok || videoProtocol.TaskPlatform != TaskPlatformWanYou || videoProtocol.Transport != ProtocolTransportTask {
		t.Fatalf("unexpected WanYou video protocol: %+v, %v", videoProtocol, ok)
	}
}

func TestHaryAIProtocolsRegistration(t *testing.T) {
	if got := ChannelBaseURLs[ChannelTypeHaryAI]; got != "https://api.haryai.com" {
		t.Fatalf("unexpected HaryAI base URL %q", got)
	}
	if got := GetChannelTypeName(ChannelTypeHaryAI); got != "HaryAI" {
		t.Fatalf("unexpected HaryAI channel name %q", got)
	}

	imageProtocol, ok := GetProtocolDefinition(ProtocolHaryAI)
	if !ok || imageProtocol.APIType != APITypeHaryAI || imageProtocol.Transport != ProtocolTransportRelay {
		t.Fatalf("unexpected HaryAI image protocol: %+v, %v", imageProtocol, ok)
	}
	videoProtocol, ok := GetProtocolDefinition(ProtocolTaskHaryAI)
	if !ok || videoProtocol.TaskPlatform != TaskPlatformHaryAI || videoProtocol.Transport != ProtocolTransportTask {
		t.Fatalf("unexpected HaryAI video protocol: %+v, %v", videoProtocol, ok)
	}
}

func TestModelHubProtocolsRegistration(t *testing.T) {
	if got := ChannelBaseURLs[ChannelTypeModelHub]; got != "https://modelhub.cc" {
		t.Fatalf("unexpected ModelHub base URL %q", got)
	}
	if got := GetChannelTypeName(ChannelTypeModelHub); got != "ModelHub" {
		t.Fatalf("unexpected ModelHub channel name %q", got)
	}

	imageProtocol, ok := GetProtocolDefinition(ProtocolModelHub)
	if !ok || imageProtocol.APIType != APITypeModelHub || imageProtocol.Transport != ProtocolTransportRelay {
		t.Fatalf("unexpected ModelHub image protocol: %+v, %v", imageProtocol, ok)
	}
	videoProtocol, ok := GetProtocolDefinition(ProtocolTaskModelHub)
	if !ok || videoProtocol.TaskPlatform != TaskPlatformModelHub || videoProtocol.Transport != ProtocolTransportTask {
		t.Fatalf("unexpected ModelHub video protocol: %+v, %v", videoProtocol, ok)
	}
}

func TestImagineArtProtocolsRegistration(t *testing.T) {
	if ChannelTypeImagineArt != 82 {
		t.Fatalf("unexpected ImagineArt channel type %d", ChannelTypeImagineArt)
	}
	if got := ChannelBaseURLs[ChannelTypeImagineArt]; got != "https://api.imagine.art" {
		t.Fatalf("unexpected ImagineArt base URL %q", got)
	}
	if got := GetChannelTypeName(ChannelTypeImagineArt); got != "ImagineArt" {
		t.Fatalf("unexpected ImagineArt channel name %q", got)
	}

	imageProtocol, ok := GetProtocolDefinition(ProtocolImagineArt)
	if !ok || imageProtocol.APIType != APITypeImagineArt || imageProtocol.Transport != ProtocolTransportRelay {
		t.Fatalf("unexpected ImagineArt image protocol: %+v, %v", imageProtocol, ok)
	}
	videoProtocol, ok := GetProtocolDefinition(ProtocolTaskImagineArt)
	if !ok || videoProtocol.TaskPlatform != TaskPlatformImagineArt || videoProtocol.Transport != ProtocolTransportTask {
		t.Fatalf("unexpected ImagineArt video protocol: %+v, %v", videoProtocol, ok)
	}
}

func TestLooplingProtocolRegistration(t *testing.T) {
	if got := ChannelBaseURLs[ChannelTypeLoopling]; got != "https://loopling.ai" {
		t.Fatalf("unexpected loopling base URL %q", got)
	}
	if got := GetChannelTypeName(ChannelTypeLoopling); got != "loopling" {
		t.Fatalf("unexpected loopling channel name %q", got)
	}
	protocol, ok := GetProtocolDefinition(ProtocolTaskLoopling)
	if !ok || protocol.TaskPlatform != TaskPlatformLoopling || protocol.Transport != ProtocolTransportTask {
		t.Fatalf("unexpected loopling protocol: %+v, %v", protocol, ok)
	}
}

func TestProtocolRegistryReturnsDefensiveCopies(t *testing.T) {
	first, ok := GetProtocolDefinition(ProtocolOpenAI)
	if !ok {
		t.Fatal("openai protocol missing")
	}
	if len(first.EndpointTypes) == 0 {
		t.Fatal("openai endpoint list is empty")
	}
	first.EndpointTypes[0] = EndpointTypeGemini
	anthropic, ok := GetProtocolDefinition(ProtocolAnthropic)
	if !ok || len(anthropic.Options) == 0 {
		t.Fatal("anthropic protocol options are missing")
	}
	anthropic.Options[0].Key = "mutated"

	second, ok := GetProtocolDefinition(ProtocolOpenAI)
	if !ok {
		t.Fatal("openai protocol missing on second lookup")
	}
	if second.EndpointTypes[0] == EndpointTypeGemini {
		t.Fatal("protocol registry leaked a mutable endpoint slice")
	}
	secondAnthropic, ok := GetProtocolDefinition(ProtocolAnthropic)
	if !ok {
		t.Fatal("anthropic protocol missing on second lookup")
	}
	if secondAnthropic.Options[0].Key == "mutated" {
		t.Fatal("protocol registry leaked a mutable option slice")
	}
}

func TestTencentProtocolPublishesImplementedImageEndpoint(t *testing.T) {
	tencent, ok := GetProtocolDefinition("tencent-hunyuan")
	if !ok {
		t.Fatal("tencent-hunyuan protocol missing")
	}

	for _, endpointType := range tencent.EndpointTypes {
		if endpointType == EndpointTypeImageGeneration {
			return
		}
	}
	t.Fatal("tencent-hunyuan protocol must publish the image-generation endpoint implemented by the Tencent VOD adaptor")
}

func TestVolcengineProtocolPublishesImplementedResponsesEndpoint(t *testing.T) {
	volcengine, ok := GetProtocolDefinition(ProtocolVolcEngine)
	if !ok {
		t.Fatal("volcengine protocol missing")
	}

	for _, endpointType := range volcengine.EndpointTypes {
		if endpointType == EndpointTypeOpenAIResponse {
			return
		}
	}
	t.Fatal("volcengine protocol must publish the Responses endpoint implemented by the Volcengine Ark adaptor")
}
