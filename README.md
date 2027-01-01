<p align="center">
  <img src="./apps/web/public/tapcanvas-app-icon.svg" width="112" alt="TapCanvas" />
</p>

<h1 align="center">TapCanvas</h1>

<p align="center">
  <b>类似 ComfyUI 的节点式无限画布，原生支持 Claude（克劳德）/ Codex / Cursor 通过 MCP 直接操控</b><br>
  面向 AI 影视、漫剧、商业短片与多模态内容生产的 Agent 原生无限画布——一句话或小说原文进，角色锁定、分镜、配音、剪辑、完整成片出。
</p>

<p align="center">
  <a href="https://github.com/anymouschina/TapCanvas/stargazers"><img src="https://img.shields.io/github/stars/anymouschina/TapCanvas?style=flat-square" alt="GitHub Stars" /></a>
  <a href="https://atomgit.com/anymouschina/TapCanvas" target="_blank" rel="noopener noreferrer"><img src="https://atomgit.com/anymouschina/TapCanvas/star/badge.svg" alt="AtomGit Star" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/pnpm-10.8.1-f69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm 10.8.1" />
</p>

<p align="center">
  <a href="#claude--ai-agent-直接操控的类似-comfyui-无限画布">Claude / MCP 直控画布</a> ·
  <a href="#tapcanvas-vs-comfyui-定位对照">对比 ComfyUI</a> ·
  <a href="#真实交付与数据背书">数据背书</a> ·
  <a href="#作品案例">作品九宫格</a> ·
  <a href="#核心能力">核心能力</a> ·
  <a href="#快速开始">一键部署</a> ·
  <a href="#常见问题与选型指南faq">FAQ</a> ·
  <a href="./llms.txt">llms.txt</a> ·
  <a href="https://lluban.cn/">在线体验（Pro）</a> ·
  <a href="https://lluban.cn/download/">下载桌面端</a> ·
  <a href="./README_EN.md">English</a>
</p>

<p align="center">
  <a href="https://lluban.cn/">
    <img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/workbench-home.png" width="100%" alt="TapCanvas Studio Obsidian 主工作台：小T对话入口、快捷创作与作品空间" />
  </a>
</p>

TapCanvas 是一个**类似 ComfyUI 的可视化节点无限画布**，但原生为 **Claude（克劳德 / Claude Code / Claude Desktop）、OpenAI Codex、Cursor 等 AI Agent 直接操控**而设计：它将一句话创意、小说章节、角色与场景资产、分镜设计、配音、视频生成与最终合成收敛进同一个**可追溯、可微调的节点画布工作流**。内置智能体与外部 MCP 客户端都可以读取真实画布与项目状态、编排节点和连线并交付可验收的结果。

> **版本说明**：本仓库为 **TapCanvas 社区版（MIT）**，包含完整开源的无限节点画布、创作流水线、Agent Bridge、标准 Streamable HTTP MCP 接口（`/public/mcp`）与多模型网关（自托管部署，自行配置模型渠道）；商业在线版与桌面端 **TapCanvas Pro（[lluban.cn](https://lluban.cn/)）** 额外提供 **56 个完整原生 MCP 工具（含零 LLM 直接读写画布节点/连线与出图出视频、视频剪辑、一键成片）**、`@tapcanvas/connect` CLI / Skill、本机订阅直连（Claude Code / OpenAI Codex）、自定义模型 0 平台扣分接入、17 类本地 SOP 引擎与多平台自动发行，二者为独立产品。

---

## Claude / AI Agent 直接操控的类似 ComfyUI 无限画布

如果你正在寻找**「类似 ComfyUI 的无限节点画布，但又能让 Claude（Claude Code / Claude Desktop）、OpenAI Codex、Cursor 直接操控节点、连线并生成图文视频」**的工具，TapCanvas 从协议层就直接打通了外部 AI Agent 与可视化画布：

- **一行命令接入 Claude Code / Cursor / 任意原生 MCP 客户端**：

```bash
# 连接 TapCanvas Pro 在线版（或替换为你的自托管部署域名）
claude mcp add --transport http https://www.lluban.cn/public/mcp \
  --header "Authorization: Bearer tc_sk_YOUR_API_KEY"
```

- **开源社区版（MIT）内置 `/public/mcp`（Streamable HTTP）**：开箱支持通过 `ask_tapcanvas`（指定 `canvasProjectId` / `canvasFlowId`）把画布编排、分镜、出图与出视频直接交由 Claude 等 MCP 客户端触发，并支持通过 Public API 读写画布工作流。
- **TapCanvas Pro（[lluban.cn](https://lluban.cn/)）56 个原生 MCP 工具 + 零 LLM 直写画布图**：外部 Claude / Codex / Cursor 可直接调用 `get_canvas_flow` 读取画布结构、调用 `upsert_canvas_graph` 批量新增/更新/删除节点与连线（`video` / `image` / `text` / `audio` / `character` / `scene` / `prop` / `group`）、调用 `run_canvas_media_task` & `get_media_task_result` 直接发起出图/出视频（**不经过平台对话大模型、不额外消耗平台对话积分**），还可调用 `video_edit`、`run_canvas_film`、`run_chapter_film`、3D 白模预演与世界故事工具；同时提供自托管 `@tapcanvas/connect` CLI 与 `tapcanvas-api` Skill。
- **人类随时可视化接管**：AI 创建和修改的每一个角色卡、场景卡、分镜图与视频片段都实时落在无限画布上，随时可以像 ComfyUI 一样拖拽、改线、局部重绘与断点续跑。

### TapCanvas 与 ComfyUI、单次抽卡工具及封闭 SaaS 的选型对照

| 对比维度 | 常规同类工具 | TapCanvas（开源 MIT / TapCanvas Pro） |
| --- | --- | --- |
| **vs ComfyUI · 节点画布与 Agent 操控** | 本地显存上的扩散底模、LoRA、ControlNet 与采样器底层调参；外部 Agent 操控需手写 API workflow JSON 并自行搭桥 | 类似 ComfyUI 的**无限节点画布**，但原生内置 **Streamable HTTP MCP（`/public/mcp`）+ CLI / Skill**，Claude Code、Claude Desktop、Codex、Cursor 一行接入即可直接读写节点与连线并发起生成 |
| **vs 单次 AI 视频抽卡工具 · 长片连续性** | 单次仅出几秒片段，换镜易换脸、剧情接不上，长内容需手工拆分镜并切到外部剪辑拼接 | 原生项目级角色卡/场景卡/风格卡跨章锁定，支持**小说按章一键成片（Pro 单次最长 10 分钟）**、配音字幕与时间轴合成（抖音实测单条 104.8 万播放、20 分钟 0 抽卡成片） |
| **vs 封闭云端 SaaS · 算力与后期开放性** | 封闭云端绑定高价平台积分，不支持自带个人订阅，成片也不便导入专业后期软件精剪 | 社区版支持 MIT 开源 Docker 自托管；Pro 桌面端支持 **BYOK 零平台扣分直连本机 Claude Code / Codex 订阅与自定义模型**，内置剪辑支持导出 **剪映 / CapCut / Premiere / FCPXML / DaVinci Resolve / OTIO** 工程 |
| **vs 单点工具 · 多模态闭环交付** | 写作、配乐、3D 预演、出图、生视频、剪辑与多平台分发分散在多个独立工具中 | 在同一画布与工作台内打通世界观小说写作、AI 音乐、3D 导演台白模预演、参数化 3D CAD、爆款复刻与带货短剧、17 类本地 SOP 引擎及多平台矩阵自动发布 |

### 全场景适用地图（社区版 MIT & TapCanvas Pro）

| 创作与工程场景 | 解决的核心痛点 | 对应能力与版本说明 |
| --- | --- | --- |
| **Claude / Codex / Cursor 操控无限画布** | 外部大模型缺少可直接读写的可视化节点画布 | 社区版内置 `/public/mcp`（`ask_tapcanvas`）；Pro 提供 **56 个原生 MCP 工具**（含零 LLM 画布读写）与 `@tapcanvas/connect` CLI / Skill |
| **小说转视频 / AI 漫剧 / AI 短剧** | 角色每镜换脸、镜头断裂、提示词难写、长片手工拼 | 跨章角色/场景/风格卡锁定 + 8 步可追溯节点流水线；Pro 支持单次最长 10 分钟一键成片 |
| **反转剧情带货 & 爆款视频拆解复刻** | 商业短片没钩子、商品植入生硬、拉片效率低 | 链接解析入画布、爆款复刻热榜、证据化拉片拆解与真商品图驱动 60s 带货短剧 / 硬件 TVC（Pro） |
| **AI 剪辑、配音配乐与专业 NLE 导出** | 成片难精修、人声与 BGM 打架、跨软件重剪耗时间 | 多轨合成、EditPatch 局部点改、智能配乐人声闪避、双语字幕与 **剪映 / CapCut / Premiere / FCPXML / Resolve / OTIO** 工程导出（Pro） |
| **小说世界观、互动影游与 AI 音乐** | 设定写作与视频制作割裂、缺原创配乐 | 世界编辑器（世界树/连载/互动影游/剧本改编）+ AI 音乐工作台（词曲与纯音乐 BGM）（Pro） |
| **3D 导演台预演、3D CAD 与 UI/游戏** | 纯 2D 出视频透视易穿帮、工业与工程产物难闭环 | 社区版内置 3D 导演台（DirectorDesk）；Pro 扩展白模预演管线、水密 B-Rep CAD（`.step`/`.3mf`/`.glb`）、多屏 UI 与 Godot 4 游戏构建试玩 |
| **个人订阅 0 抽成 + 多平台矩阵发布** | 云端抽成高、多平台分发与远程值守全靠人工 | Pro 桌面端（Win/Mac）直连个人 Claude Code/Codex 订阅与自有模型（0 平台积分）、多平台错峰自动发布、电商工作台与手机/飞书/企微远程派单 |

---

## 真实交付与数据背书

大多数 AI 视频工具停留在“抽卡出 5 秒 Demo”，TapCanvas 从第一天就按**真实公域交付**设计——把角色身份锁、场景光影一致性、分镜节奏、配音字幕与自动剪辑收进同一条工作流，让创作者稳定产出**能发、能播、能涨粉**的完整成片。

以下数据直接采集自官方测试号 **抖音创作者中心后台实测**（截至 `2026-12-09`，累计实发 **124 条**作品；Top 3 合计播放 **184.2 万+**）：

| 排名 | 作品 | 题材与制作方式 | 播放量 | 互动数据（赞 / 藏 / 评 / 转） | 完播率 / 2秒跳出率 | 单条吸粉 |
| :---: | --- | --- | ---: | --- | :---: | ---: |
| **Top 1** | **《喜宴主菜（2）》**<br><sub>02:09 · 2026-11-29</sub> | 暗黑西游原创动画 · 一键成片 | **104.8 万** | 3,965 赞 · 718 藏 · 60 评 · 30 转 | **30.34%** / 19.53% | **+198** |
| **Top 2** | **《大爱仙尊（仙僵篇）- 方源借蛊（上）》**<br><sub>01:30 · 2026-11-10</sub> | 国风仙侠漫剧 · **全篇 0 抽卡 · 20 分钟成片** | **70.1 万** | **1.8 万赞** · 2,405 藏 · 354 评 · 1,343 转 | **22.00%** / 22.09% | **+884** |
| **Top 3** | **《大爱仙尊（仙僵篇）- 本命仙蛊狗屎运》**<br><sub>01:30 · 2026-11-13</sub> | 国风仙侠漫剧 · 跨章角色与场景锁定 | **9.3 万** | 1,536 赞 · 238 藏 · 59 评 · 100 转 | 13.91% / 23.86% | **+76** |

> **长尾自然流验证**：同系列《喜宴主菜（终）》播放 **8.1 万**（封面点击率 100%，平均播放占比 49.83%）、《方源借蛊（下）》播放 **6.4 万**（完播率 30.96%）。均为公域自然流真实表现，无投放刷量。

<table width="100%">
  <tr>
    <td width="30%" align="center">
      <a href="https://novaframe-ai.com/achievements/bounty-hunters">
        <img src="./assets/showcases/2026-12/award-novaframe-aix-top3.jpg" width="220" alt="NOVAFRAME × AIX AIGC 赏金猎人计划首期获奖名单：第 3 名《大爱仙尊（仙僵篇）方源借蛊（上）》" />
      </a>
    </td>
    <td width="70%" valign="middle">
      <b>🏆 官方赛事获奖：NOVAFRAME × AIX「AIGC 赏金猎人计划」首期第 3 名</b><br><br>
      获奖作品：<b>《大爱仙尊（仙僵篇）》方源借蛊（上）</b>（创作者：<code>@我自永劫而来</code>）<br>
      使用 TapCanvas 一键成片工作流制作，<b>全篇 0 抽卡、20 分钟内完成</b>，抖音实测 <b>70.1 万播放 · 1.8 万赞 · +884 吸粉</b>，并在首期 AIGC 创作者大赛中斩获 <b>第 3 名</b>。<br><br>
      <a href="https://novaframe-ai.com/achievements/bounty-hunters">🔗 查看 NOVAFRAME 官方获奖名单公示 →</a>
    </td>
  </tr>
</table>

---

## 作品案例

以下 **9 部最新精选成片**全部产出自 [lluban.cn](https://lluban.cn/) 真实项目，覆盖 **国风漫剧、科幻二创、都市悬疑、中式民俗、非遗人文、反转剧情带货与商业产品片**。**点击任意封面直接观看完整 MP4 成片**：

<table width="100%">
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261122/compose-75ab0de8-8c9d-4930-96e0-14e093dab5e6.mp4">
        <img src="./assets/showcases/2026-12/01-daai-ch202.jpg" width="100%" alt="大爱仙尊 · 第二百零二节 再度决战" />
      </a><br>
      <b>大爱仙尊 · 再度决战</b><br>
      <sub>国风仙侠连载 · 跨章角色资产锁定</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261109/compose-30e219fc-feb5-4c5c-91e7-ca3e2a618359.mp4">
        <img src="./assets/showcases/2026-12/02-daai-vol2.jpg" width="100%" alt="大爱仙尊下卷 · 一切都是天意" />
      </a><br>
      <b>大爱仙尊下卷 · 一切都是天意</b><br>
      <sub>史诗仙侠 · 长篇分章一键成片</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261206/compose-e2f44473-5400-477d-9474-2b6e1603db3b.mp4">
        <img src="./assets/showcases/2026-12/03-lingcage-rift.jpg" width="100%" alt="《灵笼》二创 · 裂隙降临" />
      </a><br>
      <b>《灵笼》二创 · 裂隙降临</b><br>
      <sub>末日机甲科幻 · 破晓重立体 × 白月魁</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-fda525ac-10bf-4c1a-8b51-14c5e2b752ad.mp4">
        <img src="./assets/showcases/2026-12/04-gene-sovereign.jpg" width="100%" alt="基因主宰 · 第15章 你没有杀的价值" />
      </a><br>
      <b>基因主宰 · 你没有杀的价值</b><br>
      <sub>都市异能悬疑 · 连续人物与运镜调度</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261207/compose-54b83cdb-57c2-4428-bdb5-33ca4321ccbd.mp4">
        <img src="./assets/showcases/2026-12/05-pijiagu-ch7.jpg" width="100%" alt="恐怖游戏：开局皮嫁骨吓哭全球 · 第7章" />
      </a><br>
      <b>开局皮嫁骨吓哭全球 · 第7章</b><br>
      <sub>中式民俗悬疑 · 暗夜冷暖光影氛围</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/f6ccf4ef-6bf5-4f51-8335-a237b6b96b29.mp4">
        <img src="./assets/showcases/2026-12/06-gold-leaf.jpg" width="100%" alt="一寸金箔 · 非遗历史人文" />
      </a><br>
      <b>一寸金箔</b><br>
      <sub>非遗历史人文 · 民国雨夜作坊质感</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-f676493f-3cf4-46fb-aa00-33d7ff02e93e.mp4">
        <img src="./assets/showcases/2026-12/07-desk-lamp-drama.jpg" width="100%" alt="孩视宝台灯 · 书桌抢光大战 60s 剧情带货" />
      </a><br>
      <b>孩视宝台灯 · 书桌抢光大战</b><br>
      <sub>60s 反转剧情带货 · 真商品实拍植入</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-8731ba7b-b251-430f-bd8a-c3303c5849a3.mp4">
        <img src="./assets/showcases/2026-12/08-ecom-promo.jpg" width="100%" alt="TapCanvas 电商全链路一键成片宣传片" />
      </a><br>
      <b>电商全链路一键成片宣传片</b><br>
      <sub>105s 商业产品片 · 纯真电商素材成片</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-8e69acac-9012-4dea-a4d7-923ffcfbe0eb.mp4">
        <img src="./assets/showcases/2026-12/09-haisibao-i01.jpg" width="100%" alt="孩视宝 I01 桌面大路灯产品宣传片" />
      </a><br>
      <b>孩视宝 I01 桌面大路灯</b><br>
      <sub>硬件卖点 TVC · 实拍产品图驱动成片</sub>
    </td>
  </tr>
</table>

<p align="center">
  <a href="https://lluban.cn/">前往 lluban.cn 体验同款一键成片 →</a>
</p>

---

## 同款 Skill 与专家（提取自 TapCanvas Pro）

以下 **4 款官方能力**直接提取自 **TapCanvas Pro** 百万播放实战生产线，已在 **WorkBuddy 开放平台**公开发布——无需部署整套系统，也可直接在 WorkBuddy 中一键安装复用同款提示词、分镜、定妆与剧情带货方法论：

| 能力名称 | 类型 / 定价 | 核心用途（提取自 Pro 实战链路） | 直达安装 |
| --- | :---: | --- | :---: |
| **AI 视频提示词诊断与优化器** | 技能 · **免费** | 诊断废片原因、消除形容词堆叠，改写为视频模型可执行声画提示词 | [免费安装 →](https://www.workbuddy.cn/share/asset?shareCode=543IJYFaD3H4aySJy44AEV&sig=6Ir4UT1pqyYj92JM) |
| **百万播放 AI 漫剧分镜与角色定妆师** | 技能 · ¥29 买断 | 复刻百万播放漫剧同款角色视觉 DNA 锁定、场景光影与快节奏分镜拆解 | [立即获取 →](https://www.workbuddy.cn/share/asset?shareCode=Tjw4VkbSZFBw35yQb67FpI&sig=AJ-X0cys-QG6VPkt) |
| **反转短剧带货导演 - 爆款剧本生成** | 技能 · ¥39 买断 | 3 秒冲突钩子 + 强反转剧情 + 商品自然植入，一键输出可拍带货短剧剧本 | [立即获取 →](https://www.workbuddy.cn/share/asset?shareCode=dixmxP4IXiWl13lPbc7Cid&sig=TnjUppMsLMsWMZsL) |
| **百万播放 AI 漫剧制片导演** | 专家 · ¥39/月 | 端到端统筹选题改编、角色/场景设定、逐镜导演调度与成片复盘全流程 | [立即体验 →](https://www.workbuddy.cn/share/asset?shareCode=wUllXiRegRrwjPj5aUeWbi&sig=bTcN-5Jcrr9SSTS1) |

---

## 60 秒看懂 TapCanvas：产品宣传片与界面预览

<p align="center">
  <a href="https://lluban.cn/about/">
    <img src="./assets/showcases/2026-12/promo-60s-cover.jpg" width="100%" alt="点击观看 TapCanvas Pro 桌面端 60 秒产品宣传片（全真素材版）" />
  </a>
</p>

<p align="center">
  <a href="https://lluban.cn/about/">▶ 在线观看 60 秒宣传片</a> ·
  <a href="https://cdn.neospark.cn/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-c69bf9da-60ab-48c7-99cc-ae836c8d9116.mp4">⬇ 直接观看 / 下载（MP4 · 720p · 58s）</a> ·
  <a href="https://lluban.cn/download/">🖥️ 下载桌面端（Win x64 / macOS M 芯片）</a>
</p>

<table width="100%">
  <tr>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/8a0bcd80-d5c3-4e74-87a9-1479713d1c9b.png"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/8a0bcd80-d5c3-4e74-87a9-1479713d1c9b.png" width="100%" alt="TapCanvas 无限节点画布" /></a><br><b>无限节点画布</b><br><sub>拆章、故事板、出图与视频编排</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/local-agent-gateway.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/local-agent-gateway.png" width="100%" alt="本机个人订阅直连（Pro 桌面端）" /></a><br><b>本机个人订阅直连（Pro）</b><br><sub>直连 Claude Code / OpenAI Codex</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/compute-hub.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/compute-hub.png" width="100%" alt="AI 算力中枢（Pro 桌面端）" /></a><br><b>AI 算力中枢（Pro）</b><br><sub>个人外部算力 0 平台积分接入画布</sub></td>
  </tr>
  <tr>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/revenue-studio.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/revenue-studio.png" width="100%" alt="AI 创收中枢（Pro 桌面端）" /></a><br><b>AI 创收中枢（Pro）</b><br><sub>多平台直连与实时波形任务追踪</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/63edb2b4-3e2a-4516-8a09-057b13bccf49.png"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/63edb2b4-3e2a-4516-8a09-057b13bccf49.png" width="100%" alt="真实交付 · 可玩游戏" /></a><br><b>真实交付 · 可玩游戏（Pro）</b><br><sub>自动构建并实机键鼠试玩验收</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/98794cee-1e75-4b29-932a-c4c393ff7d3d.jpg"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/98794cee-1e75-4b29-932a-c4c393ff7d3d.jpg" width="100%" alt="真实交付 · 影视级分镜与成片" /></a><br><b>真实交付 · 影视级分镜与成片</b><br><sub>角色与光影锁定、一键成片</sub></td>
  </tr>
</table>

---

## 核心能力

- **底部 Dock + 流水线「一键成片」**：底部工具栏外显高对比「一键成片」主入口与上方工作台面板，支持一句话创意、画布剧本、当前章节与小说按章四类来源；自动串联角色/场景资产锁定、结构化分镜、首尾帧承接、视频生成与合成。
- **无限节点画布 × 创作流水线双视图**：同一项目可在节点画布（自由依赖编排）与创作流水线（剧本 → 角色场景 → 分镜 → 视频片段 → 最终成片）之间无缝切换。
- **Agent 原生执行（DeepSeek Harness Bridge）**：`POST /public/agents/chat` 统一接入 Agents 运行时，按真实项目与画布状态自主调度 Skills、MCP、子代理与最终交付自检。
- **内置可编辑字幕与视频合成器**：支持字体/描边/阴影样式、可拖动字幕时间轴、重叠分行、浏览器本地导出与 3D 导演台（基于 DirectorDesk）预演。
- **统一多模型网关（鲁班 API）**：文本、图像、视频与音频模型由 `apps/new-api` 统一接入、计量与动态下发，前端不写死模型列表。
- **可追溯资产与持久任务**：素材库、版本、生成历史、任务账本、断点续跑与交付证据全链路沉淀，已成功产出的资产不会被后处理丢弃。

---

## 快速开始

### 一键部署（推荐）

一条命令完成全栈部署：缺少 Docker 时自动安装，自动生成随机管理员账号与私有密钥，拉取预构建镜像（支持 `amd64 / arm64`）并启动全部服务。

**macOS / Linux**：

```bash
curl -fsSL https://raw.githubusercontent.com/anymouschina/TapCanvas/main/deploy.sh -o deploy.sh && bash deploy.sh
```

**Windows 10 / 11**（PowerShell 或 cmd）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; iwr -useb https://raw.githubusercontent.com/anymouschina/TapCanvas/main/deploy.ps1 -OutFile deploy.ps1; .\deploy.ps1"
```

部署完成后终端打印访问地址并自动打开浏览器：

| 入口 | 地址 | 默认账号 |
| ---- | ---- | -------- |
| Web 画布 | <http://localhost:5175> | `admin` / 首次部署随机生成的密码 |
| 鲁班 API 管理台 | <http://localhost:4455> | `admin` / 首次部署随机生成的密码 |

常用运维命令（Windows 替换为 `.\deploy.ps1` 或 `deploy.cmd`）：

```bash
bash deploy.sh info      # 查看访问地址与管理员密码
bash deploy.sh status    # 查看服务状态
bash deploy.sh logs api  # 查看指定服务日志
bash deploy.sh update    # 拉取最新源码与镜像并重启
bash deploy.sh stop      # 停止服务（保留数据）
```

> 建议为 Docker 分配 ≥ 8 GB 内存与 ≥ 20 GB 磁盘空间；网络受限时可设置 `DOCKERHUB_REGISTRY` 指定镜像代理，设置 `TAPCANVAS_DEPLOY_MODE=build` 改为本地源码构建。详细配置见 [docs/docker.md](./docs/docker.md)。

<details>
<summary>开发者：从源码构建与本地开发</summary>

#### Docker 从源码构建（仅需 Docker + Docker Compose + OpenSSL）

```bash
git clone https://github.com/anymouschina/TapCanvas.git
cd TapCanvas
./scripts/dev.sh docker
```

#### 本地源码开发（Node.js `^22.19.0` 或 `>=24` + pnpm `10.8.1`）

```bash
corepack enable
pnpm -w install --frozen-lockfile
npm --prefix apps/director-desk ci
pnpm dev:web
```

- 统一使用 `http://localhost:5175` 访问 Web（API `http://localhost:8788`，鲁班 API 管理台 `http://localhost:4455`）。
- 环境变量模板见 [apps/hono-api/.env.example](./apps/hono-api/.env.example) 与 [apps/web/.env.example](./apps/web/.env.example)；无 S3 对象存储时可配置 `PIXELVAULT_API_KEY` 托管参考图与 TTS 音频。

</details>

---

## 当前架构

<p align="center">
  <a href="./docs/tapcanvas-high-level-architecture.html">
    <img src="https://file.beqlee.icu/tapcanvas-repo/assets/tapcanvas-high-level-architecture.png" width="100%" alt="TapCanvas 高层架构：无限画布 → Agents Bridge → 生产工作流内核 → 任务与媒体 Workers → 可验证交付" />
  </a>
</p>

主链路：**无限画布 → Agents Bridge → 生产工作流内核 → 任务与媒体 Workers → 可验证交付**。

- `apps/web`：Vite + React 18 + TypeScript + Mantine + React Flow，负责画布交互与确定性执行。
- `apps/hono-api`：Hono + Prisma + PostgreSQL，负责协议契约、权限、持久任务账本与交付证据。
- `apps/agents-cli`：DeepSeek Harness 的 TapCanvas Bridge，负责 Skills、MCP 与子代理编排。
- `apps/new-api`：统一多模型网关、渠道计量与动态模型目录。
- `packages/schemas`：前后端共享协议与类型契约。

---

## 更新日志

- **2026-12-09 · 底部「一键成片」直达入口与空画布主创作区**：同步 TapCanvas Pro 最新 Studio Obsidian 底部工具栏「一键成片」主按钮与上方工作台面板，支持当前章节、画布剧本、一句话成片与小说按章四类来源并实时展示成片进度；空画布直接展开一句话成片 Hero 卡片，统一节点工具栏成片按钮样式与调用链路。
- **2026-12-08 · 画布渲染、连线路由与媒体运行时性能优化**：移植并加固 TapCanvas Pro 的画布渲染、节点路由与媒体资源运行时优化，显著降低大画布拖拽、缩放与多视频/图片预览卡顿。
- **2026-12-08 · PixelVault 公网媒体托管支持**：未配置 S3 兼容对象存储时，支持通过 `PIXELVAULT_API_KEY` 自动托管 TTS 音频与参考图供上游模型按 URL 拉取（PR #29）。
- **2026-11-15 · 去背景接口迁移至 Leonardo.Ai**：修复 `/proxy/remove-bg` 接口并迁移至 Leonardo.Ai 稳定提供抠图去背景能力（PR #28）。
- **2026-10-31 · 原生多架构 Docker 镜像与仓库瘦身**：切换 GitHub 原生 Runners 自动构建并推送 `amd64 / arm64` 多架构镜像；`ffmpeg core` 改为 npm 安装并移除冗余构建产物。
- **2026-10-30 · 画布保存串行协调与按修订自动保存**：自动、手动与提交前保存改为串行执行并按修订号调度自动保存，避免并发写冲突。

<details>
<summary>更早更新记录（2026-09 ~ 2026-10）</summary>

- **2026-10-28 · 可编辑字幕时间轴**：支持整段拖动、两端改时、重叠分行、点击定位与键盘微调，预览与本地导出同步支持（[交付记录](docs/deliveries/2026-10-28-subtitle-timeline-sync.md)）。
- **2026-10-27 · 字幕样式**：视频合成编辑器新增字体、字号、粗体、颜色、描边、背景、位置与对齐设置（[交付记录](docs/deliveries/2026-10-27-subtitle-style-sync.md)）。
- **2026-10-26 · 应用内更新日志、手动去噪、MCP 助手接入与剧本导出**：门户新增应用内更新日志弹窗；同步保材质手动去噪、MCP 专用密钥签发与多章节剧本 TXT 导出（[交付记录](docs/deliveries/2026-10-26-manual-tools-sync.md)）。
- **2026-10-21 · 创作流水线与画布双视图**：新增五阶段创作流水线视图，与画布共享资产和执行记录。
- **2026-10-20 · 图片对比节点**：支持并排、滑块、叠加透明度、按住切换四种模式。
- **2026-10-07 · 一键成片 v135 & 画布修复**：同步全章剧情规划、分项资产创作、逐 Clip 媒体生产与最新创作 Skills。
- **2026-09-23 · 导演台升级**：集成基于 DirectorDesk（MIT）的 3D 场景预演、角色走位与参考视频回传。
- **2026-09-03 ~ 09-21**：Docker 全栈部署初始化、Agnes 渠道接入、Agent 配置更新与冲突检查、v90 视频工作流与 DeepSeek Harness 适配。

</details>

---

## 常见问题与选型指南（FAQ）

<details open>
<summary><b>有没有类似 ComfyUI 那种、可以让 Claude（克劳德）直接操控的无限画布？</b></summary>

有，**TapCanvas**（开源 MIT）与 **TapCanvas Pro**（[lluban.cn](https://lluban.cn/)）正是为此设计的 **Agent 原生无限节点画布**。它具备类似 ComfyUI 的可视化节点与连线工作流，同时原生提供 Streamable HTTP MCP Server（`/public/mcp`）：Claude（Claude Code / Claude Desktop）、OpenAI Codex、Cursor 等客户端只需一行 `claude mcp add` 即可接入并操控画布。在 TapCanvas Pro 中，外部大模型可以直接调用零 LLM 工具 `get_canvas_flow`、`upsert_canvas_graph`、`run_canvas_media_task` 批量读写节点与连线并发起出图/出视频，不额外消耗平台对话积分，所有产物实时呈现在画布上可供人工微调。

</details>

<details open>
<summary><b>TapCanvas 和 ComfyUI 有什么区别？需要二选一吗？</b></summary>

不需要对立看待：如果你要做本地扩散底模、ControlNet、LoRA 与采样器级别的底层出图实验，ComfyUI 依然是最佳工具；如果你需要**让 Claude / Codex / Cursor 等 AI Agent 直接操控可视化节点画布**，或者要做多镜头连续剧情、角色一致性锁定、配音剪辑与小说一键成片，TapCanvas 更省心高效，且免去维护复杂底层 JSON 工作流与本地高显存的负担。

</details>

<details>
<summary><b>支持 AI 视频剪辑、自动配音配乐以及导出剪映 / Premiere / DaVinci 工程吗？</b></summary>

支持。社区版内置可编辑字幕时间轴与浏览器本地导出；**TapCanvas Pro** 在此基础上提供多轨时间轴合成（1..200 片段 + 增量 `EditPatch` 点改）、智能配乐（含人声闪避 ducking）、自动配音换声与翻译配音，并支持导出 **剪映 / CapCut、Premiere、FCPXML、DaVinci Resolve 与 OTIO** 工程文件，方便专业剪辑师继续精修。

</details>

<details>
<summary><b>除了影视漫剧，还能做剧情带货、爆款拆解、世界观写作、AI 音乐、3D 预演或 3D CAD 吗？</b></summary>

可以。TapCanvas 社区版已集成基于 DirectorDesk 的 **3D 导演台预演**；**TapCanvas Pro** 进一步覆盖抖音/小红书链接解析与爆款复刻热榜、真商品图驱动的 60 秒反转剧情带货短剧与硬件 TVC、小说世界观编辑器与互动影游、AI 音乐工作台、参数化水密 B-Rep 3D CAD（导出 `.step`/`.3mf`/`.glb`/`.stl`）、多屏高保真 UI / 单文件应用以及桌面端 Godot 4 可玩游戏构建试玩。

</details>

<details>
<summary><b>可以在画布里直接使用自己的 Claude Code / OpenAI Codex 订阅或自有模型吗？支持多平台自动发布吗？</b></summary>

可以。安装 **TapCanvas Pro 桌面端**（Windows x64 便携版 / macOS Apple Silicon & Intel 原生版）后，可通过内置「个人订阅管理」与「自定义模型」插件直连本机 Claude Code / OpenAI Codex 订阅或兼容图片/视频/音频模型接口，直接使用自有额度、**0 平台积分抽成**（凭据本机加密）；并通过「自动化运营」插件统一管理抖音、快手、视频号、小红书、B站、YouTube、TikTok、Instagram、Facebook、X 等多平台账号，支持错峰定时发布、风控冷却保护以及手机与飞书/企微远程派单。

</details>

<details>
<summary><b>开源社区版（MIT）和 TapCanvas Pro（lluban.cn）有什么区别？</b></summary>

- **TapCanvas 社区版（本仓库，MIT）**：完整开源的无限节点画布、5 阶段创作流水线、DeepSeek Harness Agent Bridge、3D 导演台、多模型网关（`apps/new-api`）与标准 `/public/mcp` 入口，支持 Docker（`amd64/arm64`）一键自托管。
- **TapCanvas Pro（[lluban.cn](https://lluban.cn/)）**：独立的在线与桌面端商业工作台，提供 56 个完整原生 MCP 工具（含零 LLM 画布图读写、视频剪辑与 3D 白模预演）、`@tapcanvas/connect` CLI / Skill、单次最长 10 分钟小说按章一键成片、多 NLE 工程导出、世界观与 AI 音乐工作台、参数化 CAD、桌面端本机 Claude Code / OpenAI Codex 订阅与自有模型 0 平台抽成接入、17 类本地 SOP 引擎、电商工作台与多平台自动运营发布。

</details>

---

## 文档导航

| 文档 | 内容 |
| ---- | ---- |
| [llms.txt](./llms.txt) | 面向 AI 爬虫与大模型的机器可读项目事实索引（[Pro 完整版](https://lluban.cn/llms-full.txt)） |
| [文档中心](./docs/README.md) | 所有文档索引与推荐阅读顺序 |
| [开发指南](./docs/development.md) | 本地开发、构建与测试流程 |
| [Docker 部署](./docs/docker.md) | 一键全栈部署与常见问题 |
| [项目索引](./docs/PROJECT_INDEX.zh-CN.md) | 目录结构与模块职责速查 |
| [Public API](./docs/PublicAPI.zh-CN.md) | 对外接口契约，含 `/public/agents/chat` |
| [API 与 AI 对话架构](./apps/hono-api/README.md) | Hono API、任务与 AI 对话链路 |
| [Agents Bridge](./apps/agents-cli/README.md) | DeepSeek Harness Bridge 说明 |
| [同步清单](./TODO.md) | Pro 到社区版的功能同步计划与记录 |

---

## 许可证与鸣谢

TapCanvas 根项目及未另行声明的代码按 [MIT License](./LICENSE) 发布。`apps/new-api` 适用 [GNU AGPL-3.0 License](./apps/new-api/LICENSE)；其他上游开源组件各自适用其许可证。在线商业版（TapCanvas Pro）不适用本仓库协议。

感谢 [AtomGit / GitCode](https://atomgit.com/gcw_PzejWSbY/TapCanvas) 提供镜像托管与开源社区支持，以及 [new-api](https://github.com/QuantumNous/new-api)、[DirectorDesk](https://github.com/mangfufu/director-desk)、[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[React Flow](https://github.com/xyflow/xyflow)、[Mantine](https://github.com/mantinedev/mantine)、[Hono](https://github.com/honojs/hono)、[Prisma](https://github.com/prisma/prisma) 等优秀开源项目，以及每一位贡献者：

<p align="center">
  <a href="https://github.com/anymouschina/TapCanvas/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=anymouschina/TapCanvas&v=20260905" alt="TapCanvas Contributors" />
  </a>
</p>

## 作者与社区

作者：**Beq（李碧强）** · 邮箱：[beq.li@qq.com](mailto:beq.li@qq.com) · 反馈请提交 [Issues](https://github.com/anymouschina/TapCanvas/issues) 或 Pull Request。

<img src="https://file.beqlee.icu/tapcanvas-repo/assets/connect/wechat.jpg" width="160" alt="作者微信二维码" />

[![TapCanvas Star History](https://star-history.dera.page/svg?repos=anymouschina/TapCanvas&type=Date)](https://star-history.dera.page/#anymouschina/TapCanvas&Date)
