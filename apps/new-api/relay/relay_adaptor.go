package relay

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/relay/channel"
	"github.com/QuantumNous/new-api/relay/channel/agnes"
	"github.com/QuantumNous/new-api/relay/channel/ali"
	"github.com/QuantumNous/new-api/relay/channel/amux"
	"github.com/QuantumNous/new-api/relay/channel/apimart"
	"github.com/QuantumNous/new-api/relay/channel/aws"
	"github.com/QuantumNous/new-api/relay/channel/baidu"
	"github.com/QuantumNous/new-api/relay/channel/baidu_v2"
	"github.com/QuantumNous/new-api/relay/channel/claude"
	"github.com/QuantumNous/new-api/relay/channel/cloudflare"
	"github.com/QuantumNous/new-api/relay/channel/code0ai"
	"github.com/QuantumNous/new-api/relay/channel/codex"
	"github.com/QuantumNous/new-api/relay/channel/cohere"
	"github.com/QuantumNous/new-api/relay/channel/coze"
	"github.com/QuantumNous/new-api/relay/channel/deepseek"
	"github.com/QuantumNous/new-api/relay/channel/dify"
	"github.com/QuantumNous/new-api/relay/channel/droid"
	"github.com/QuantumNous/new-api/relay/channel/evolink"
	"github.com/QuantumNous/new-api/relay/channel/gemini"
	"github.com/QuantumNous/new-api/relay/channel/haryai"
	"github.com/QuantumNous/new-api/relay/channel/imagineart"
	"github.com/QuantumNous/new-api/relay/channel/jimeng"
	"github.com/QuantumNous/new-api/relay/channel/jina"
	"github.com/QuantumNous/new-api/relay/channel/kiro"
	"github.com/QuantumNous/new-api/relay/channel/lingjing"
	"github.com/QuantumNous/new-api/relay/channel/magic666"
	"github.com/QuantumNous/new-api/relay/channel/minimax"
	"github.com/QuantumNous/new-api/relay/channel/mistral"
	"github.com/QuantumNous/new-api/relay/channel/modelhub"
	"github.com/QuantumNous/new-api/relay/channel/mokaai"
	"github.com/QuantumNous/new-api/relay/channel/moonshot"
	"github.com/QuantumNous/new-api/relay/channel/ollama"
	"github.com/QuantumNous/new-api/relay/channel/onefourseven"
	"github.com/QuantumNous/new-api/relay/channel/openai"
	"github.com/QuantumNous/new-api/relay/channel/palm"
	"github.com/QuantumNous/new-api/relay/channel/perplexity"
	"github.com/QuantumNous/new-api/relay/channel/replicate"
	"github.com/QuantumNous/new-api/relay/channel/rightcode"
	"github.com/QuantumNous/new-api/relay/channel/runninghub"
	"github.com/QuantumNous/new-api/relay/channel/siliconflow"
	"github.com/QuantumNous/new-api/relay/channel/submodel"
	taskagnes "github.com/QuantumNous/new-api/relay/channel/task/agnes"
	taskali "github.com/QuantumNous/new-api/relay/channel/task/ali"
	taskapimart "github.com/QuantumNous/new-api/relay/channel/task/apimart"
	taskdoubao "github.com/QuantumNous/new-api/relay/channel/task/doubao"
	taskevolink "github.com/QuantumNous/new-api/relay/channel/task/evolink"
	taskfunai "github.com/QuantumNous/new-api/relay/channel/task/funai"
	taskGemini "github.com/QuantumNous/new-api/relay/channel/task/gemini"
	"github.com/QuantumNous/new-api/relay/channel/task/hailuo"
	taskharyai "github.com/QuantumNous/new-api/relay/channel/task/haryai"
	taskheyroute "github.com/QuantumNous/new-api/relay/channel/task/heyroute"
	taskimagineart "github.com/QuantumNous/new-api/relay/channel/task/imagineart"
	taskjimeng "github.com/QuantumNous/new-api/relay/channel/task/jimeng"
	"github.com/QuantumNous/new-api/relay/channel/task/kling"
	taskloopling "github.com/QuantumNous/new-api/relay/channel/task/loopling"
	taskmagic666 "github.com/QuantumNous/new-api/relay/channel/task/magic666"
	taskmegaby "github.com/QuantumNous/new-api/relay/channel/task/megaby"
	taskmodelhub "github.com/QuantumNous/new-api/relay/channel/task/modelhub"
	tasksora "github.com/QuantumNous/new-api/relay/channel/task/sora"
	"github.com/QuantumNous/new-api/relay/channel/task/suno"
	taskvertex "github.com/QuantumNous/new-api/relay/channel/task/vertex"
	taskVidu "github.com/QuantumNous/new-api/relay/channel/task/vidu"
	taskvolcmediakit "github.com/QuantumNous/new-api/relay/channel/task/volcmediakit"
	taskwanyou "github.com/QuantumNous/new-api/relay/channel/task/wanyou"
	taskwuyinkeji "github.com/QuantumNous/new-api/relay/channel/task/wuyinkeji"
	"github.com/QuantumNous/new-api/relay/channel/tencent"
	"github.com/QuantumNous/new-api/relay/channel/vertex"
	"github.com/QuantumNous/new-api/relay/channel/volcengine"
	"github.com/QuantumNous/new-api/relay/channel/wanyou"
	"github.com/QuantumNous/new-api/relay/channel/wuyinkeji"
	"github.com/QuantumNous/new-api/relay/channel/xai"
	"github.com/QuantumNous/new-api/relay/channel/xunfei"
	"github.com/QuantumNous/new-api/relay/channel/zhipu"
	"github.com/QuantumNous/new-api/relay/channel/zhipu_4v"
	"github.com/gin-gonic/gin"
)

func GetAdaptor(apiType int, protocolID string) channel.Adaptor {
	switch protocolID {
	case constant.ProtocolDroidAnthropic, constant.ProtocolDroidResponses, constant.ProtocolDroidChat, constant.ProtocolDroidGemini:
		return droid.NewAdaptor(protocolID)
	}
	switch apiType {
	case constant.APITypeAli:
		return &ali.Adaptor{}
	case constant.APITypeAnthropic:
		return &claude.Adaptor{}
	case constant.APITypeBaidu:
		return &baidu.Adaptor{}
	case constant.APITypeGemini:
		return &gemini.Adaptor{}
	case constant.APITypeOpenAI:
		return &openai.Adaptor{}
	case constant.APITypePaLM:
		return &palm.Adaptor{}
	case constant.APITypeTencent:
		return &tencent.Adaptor{}
	case constant.APITypeXunfei:
		return &xunfei.Adaptor{}
	case constant.APITypeZhipu:
		return &zhipu.Adaptor{}
	case constant.APITypeZhipuV4:
		return &zhipu_4v.Adaptor{}
	case constant.APITypeOllama:
		return &ollama.Adaptor{}
	case constant.APITypePerplexity:
		return &perplexity.Adaptor{}
	case constant.APITypeAws:
		return &aws.Adaptor{}
	case constant.APITypeCohere:
		return &cohere.Adaptor{}
	case constant.APITypeDify:
		return &dify.Adaptor{}
	case constant.APITypeJina:
		return &jina.Adaptor{}
	case constant.APITypeCloudflare:
		return &cloudflare.Adaptor{}
	case constant.APITypeSiliconFlow:
		return &siliconflow.Adaptor{}
	case constant.APITypeVertexAi:
		return &vertex.Adaptor{}
	case constant.APITypeMistral:
		return &mistral.Adaptor{}
	case constant.APITypeDeepSeek:
		return &deepseek.Adaptor{}
	case constant.APITypeMokaAI:
		return &mokaai.Adaptor{}
	case constant.APITypeVolcEngine:
		return &volcengine.Adaptor{}
	case constant.APITypeBaiduV2:
		return &baidu_v2.Adaptor{}
	case constant.APITypeOpenRouter:
		return &openai.Adaptor{}
	case constant.APITypeXinference:
		return &openai.Adaptor{}
	case constant.APITypeXai:
		return &xai.Adaptor{}
	case constant.APITypeCoze:
		return &coze.Adaptor{}
	case constant.APITypeJimeng:
		return &jimeng.Adaptor{}
	case constant.APITypeMoonshot:
		return &moonshot.Adaptor{} // Moonshot uses Claude API
	case constant.APITypeSubmodel:
		return &submodel.Adaptor{}
	case constant.APITypeMiniMax:
		return &minimax.Adaptor{}
	case constant.APITypeReplicate:
		return &replicate.Adaptor{}
	case constant.APITypeCodex:
		return &codex.Adaptor{}
	case constant.APITypeWuyinkeji:
		return &wuyinkeji.Adaptor{}
	case constant.APITypeApimart:
		return &apimart.Adaptor{}
	case constant.APITypeRightCode:
		return &rightcode.Adaptor{}
	case constant.APITypeMagic666:
		return &magic666.Adaptor{}
	case constant.APIType147AI:
		return &onefourseven.Adaptor{}
	case constant.APITypeAmux:
		return &amux.Adaptor{}
	case constant.APITypeCode0AI:
		return &code0ai.Adaptor{}
	case constant.APITypeLingjing:
		return &lingjing.Adaptor{}
	case constant.APITypeEvolink:
		return &evolink.Adaptor{}
	case constant.APITypeRunningHub:
		return &runninghub.Adaptor{}
	case constant.APITypeKiro:
		return &kiro.Adaptor{}
	case constant.APITypeFlow2API:
		return &openai.Adaptor{}
	case constant.APITypeAgnes:
		return &agnes.Adaptor{}
	case constant.APITypeWanYou:
		return &wanyou.Adaptor{}
	case constant.APITypeHaryAI:
		return &haryai.Adaptor{}
	case constant.APITypeModelHub:
		return &modelhub.Adaptor{}
	case constant.APITypeImagineArt:
		return &imagineart.Adaptor{}
	}
	return nil
}

func GetTaskPlatform(c *gin.Context) constant.TaskPlatform {
	protocol, ok := common.GetContextKeyType[constant.ProtocolDefinition](c, constant.ContextKeyChannelProtocol)
	if !ok || protocol.Transport != constant.ProtocolTransportTask {
		return ""
	}
	return protocol.TaskPlatform
}

func GetTaskAdaptor(platform constant.TaskPlatform) channel.TaskAdaptor {
	switch platform {
	//case constant.APITypeAIProxyLibrary:
	//	return &aiproxy.Adaptor{}
	case constant.TaskPlatformSuno:
		return &suno.TaskAdaptor{}
	case constant.TaskPlatformAli:
		return &taskali.TaskAdaptor{}
	case constant.TaskPlatformKling:
		return &kling.TaskAdaptor{}
	case constant.TaskPlatformJimeng:
		return &taskjimeng.TaskAdaptor{}
	case constant.TaskPlatformVertex:
		return &taskvertex.TaskAdaptor{}
	case constant.TaskPlatformVidu:
		return &taskVidu.TaskAdaptor{}
	case constant.TaskPlatformDoubao:
		return &taskdoubao.TaskAdaptor{}
	case constant.TaskPlatform(constant.ProtocolTaskHeyRoute):
		return &taskheyroute.TaskAdaptor{}
	case constant.TaskPlatformSora:
		return &tasksora.TaskAdaptor{}
	case constant.TaskPlatformGemini:
		return &taskGemini.TaskAdaptor{}
	case constant.TaskPlatformMiniMax:
		return &hailuo.TaskAdaptor{}
	case constant.TaskPlatformMiniMaxV2:
		return &hailuo.V2TaskAdaptor{}
	case constant.TaskPlatformWuyinkeji:
		return &taskwuyinkeji.TaskAdaptor{}
	case constant.TaskPlatformAPIMart:
		return &taskapimart.TaskAdaptor{}
	case constant.TaskPlatformEvolink:
		return &taskevolink.TaskAdaptor{}
	case constant.TaskPlatformFunAI:
		return &taskfunai.TaskAdaptor{}
	case constant.TaskPlatformMegaby:
		return &taskmegaby.TaskAdaptor{}
	case constant.TaskPlatformMagic666:
		return &taskmagic666.TaskAdaptor{}
	case constant.TaskPlatformMediaKit:
		return &taskvolcmediakit.TaskAdaptor{}
	case constant.TaskPlatformAgnes:
		return &taskagnes.TaskAdaptor{}
	case constant.TaskPlatformWanYou:
		return &taskwanyou.TaskAdaptor{}
	case constant.TaskPlatformHaryAI:
		return &taskharyai.TaskAdaptor{}
	case constant.TaskPlatformModelHub:
		return &taskmodelhub.TaskAdaptor{}
	case constant.TaskPlatformImagineArt:
		return &taskimagineart.TaskAdaptor{}
	case constant.TaskPlatformLoopling:
		return &taskloopling.TaskAdaptor{}
	}
	return nil
}
