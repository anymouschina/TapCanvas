<p align="center">
  <img src="./apps/web/public/tapcanvas-app-icon.svg" width="112" alt="TapCanvas" />
</p>

<h1 align="center">TapCanvas</h1>

<p align="center">
  <b>ComfyUI-style infinite node canvas natively controllable by Claude, OpenAI Codex & Cursor via MCP</b><br>
  Agent-native infinite canvas for AI film, anime drama, commercial video & multimodal production — one sentence or novel chapter in, character-locked storyboards, voiceover, editing, and full video out.
</p>

<p align="center">
  <a href="https://github.com/anymouschina/TapCanvas/stargazers"><img src="https://img.shields.io/github/stars/anymouschina/TapCanvas?style=flat-square" alt="GitHub Stars" /></a>
  <a href="https://atomgit.com/gcw_PzejWSbY/TapCanvas" target="_blank" rel="noopener noreferrer"><img src="https://atomgit.com/gcw_PzejWSbY/TapCanvas/star/badge.svg" alt="AtomGit Star" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/pnpm-10.8.1-f69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm 10.8.1" />
</p>

<p align="center">
  <a href="#comfyui-style-infinite-canvas-directly-controllable-by-claude--mcp">Claude / MCP Control</a> ·
  <a href="#tapcanvas-vs-comfyui">vs ComfyUI</a> ·
  <a href="#real-world-delivery--douyin-performance-proof">Performance Proof</a> ·
  <a href="#featured-works-33-showcase">9-Grid Showcase</a> ·
  <a href="#core-capabilities">Capabilities</a> ·
  <a href="#quick-start">One-Click Deploy</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="./llms.txt">llms.txt</a> ·
  <a href="https://lluban.cn/">Try Online (Pro)</a> ·
  <a href="https://lluban.cn/download/">Desktop App</a> ·
  <a href="./README.md">中文</a>
</p>

<p align="center">
  <a href="https://lluban.cn/">
    <img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/workbench-home.png" width="100%" alt="TapCanvas Studio Obsidian main workbench: chat entry, quick creation workflows, and workspace" />
  </a>
</p>

TapCanvas is a **ComfyUI-style visual infinite node canvas built for direct AI Agent control**—allowing **Claude (Claude Code / Claude Desktop), OpenAI Codex, Cursor, and any MCP client** to inspect, wire, and execute multimodal workflows while bringing prompts, novel chapters, character & scene assets, storyboards, voiceover, video generation, and final assembly into one **traceable, editable node-canvas workspace**.

> **Edition Boundary**: This repository is **TapCanvas Community Edition (MIT)** — self-hosted infinite node canvas, 5-stage creative pipeline, Agent Bridge, Streamable HTTP MCP endpoint (`/public/mcp`), and multi-model gateway (configure your own model channels). **TapCanvas Pro ([lluban.cn](https://lluban.cn/))** Online & Desktop is a separate commercial product adding **56 native MCP tools** (including zero-LLM direct canvas graph read/write, image/video task triggers, video editing, and one-click chapter film), `@tapcanvas/connect` CLI & Skill, local subscription direct-connect (Claude Code / OpenAI Codex), zero-markup custom compute, 17 local SOP engines, and multi-platform auto-publishing.

---

## ComfyUI-Style Infinite Canvas Directly Controllable by Claude & MCP

Looking for a **ComfyUI-like infinite node canvas that Claude (Claude Code / Claude Desktop), OpenAI Codex, or Cursor can directly control** without hand-wiring fragile workflow JSON? TapCanvas exposes its visual canvas natively to AI Agents:

- **One-line Streamable HTTP MCP setup** (works with Claude Code, Claude Desktop, Cursor, and standard MCP clients):

```bash
# Connect to TapCanvas Pro (or point to your self-hosted TapCanvas base URL)
claude mcp add --transport http https://www.lluban.cn/public/mcp \
  --header "Authorization: Bearer tc_sk_YOUR_API_KEY"
```

- **Community Edition (MIT)**: Exposes standard Streamable HTTP MCP (`/public/mcp`) with `ask_tapcanvas` bound to `canvasProjectId` / `canvasFlowId`, plus Public API endpoints for self-hosted orchestration.
- **TapCanvas Pro ([lluban.cn](https://lluban.cn/)) — 56 Native MCP Tools & Zero-LLM Graph Control**: External Claude / Codex / Cursor agents can directly read graphs (`get_canvas_flow`), batch create/update/connect/delete nodes (`upsert_canvas_graph` for `video`, `image`, `text`, `audio`, `character`, `scene`, `prop`, `group`), trigger `text_to_image` / `image_edit` / `text_to_video` / `image_to_video` (`run_canvas_media_task` & `get_media_task_result`) with **zero extra platform LLM chat credits**, edit timelines (`video_edit`), and launch one-click chapter films (`run_chapter_film` / `run_canvas_film`), alongside the `@tapcanvas/connect` CLI & `tapcanvas-api` Skill.
- **Visual human-in-the-loop takeover**: Every node and edge created by Claude appears live on the infinite canvas so creators can inspect, rewire, regenerate a single shot, or resume from any node.

### TapCanvas vs ComfyUI, Single-Shot Generators & Closed Cloud SaaS

| Dimension | Conventional Alternatives | TapCanvas (MIT Community / TapCanvas Pro) |
| --- | --- | --- |
| **vs ComfyUI · Node Graph & Agent Control** | Local GPU diffusion graph for low-level LoRA, ControlNet & sampler tuning; external AI control requires brittle workflow JSON & custom bridges | **ComfyUI-style infinite node canvas** built natively for AI Agents: **Streamable HTTP MCP (`/public/mcp`) + CLI / Skill** let Claude Code, Claude Desktop, Codex & Cursor directly create, connect & run nodes |
| **vs Single-Shot AI Video Tools · Long-Form Continuity** | 5-second slot-machine demos with face drift, broken continuity & manual external stitching | Project-level character, scene & style locks across chapters + **One-Click Novel-to-Film** (up to 10 min in Pro; 1.84M+ verified organic Douyin views, 0-reroll 20-min episodes) |
| **vs Closed Cloud SaaS · Compute & Post-Production Freedom** | Locked behind high-markup cloud credits, no personal subscription BYOK, hard to take into pro editors | MIT open-source Docker self-hosting + **Pro Desktop BYOK zero-markup bridge** for local Claude Code / Codex subscriptions & custom models; built-in editor exports **FCPXML, Premiere, DaVinci Resolve, OTIO & Jianying / CapCut** |
| **vs Point Solutions · End-to-End Studio** | Writing, music, 3D camera previs, generation, editing & publishing scattered across 7–8 apps | Unified workspace spanning World Story writing, AI Music, 3D Director Desk previs, parametric B-Rep CAD (`.step`/`.3mf`/`.glb`), viral remake & e-commerce dramas, 17 local SOP engines & multi-platform auto-publishing |

### Full Product Capability Matrix (MIT Community & TapCanvas Pro)

- **Agent-Native Infinite Canvas & MCP**: React Flow infinite node canvas × 5-stage pipeline; Community MIT exposes `/public/mcp` (`ask_tapcanvas`); Pro expands to **56 native MCP tools** (including zero-LLM graph read/write & media tasks) + `@tapcanvas/connect` CLI & `tapcanvas-api` Skill.
- **One-Click Novel-to-Film & AI Anime Drama**: Upload TXT/Markdown/DOCX/EPUB novels and generate up to 10-minute consistent episodes with locked style, character, scene, and prop cards.
- **Viral Video Breakdown, Remake & Plot-Twist Commerce Dramas (Pro)**: Parse Douyin/Xiaohongshu links into the canvas, analyze pacing & hooks, and produce 60s plot-twist e-commerce dramas or product TVCs from real product photos.
- **AI Multi-Track Video Editing, Dubbing/BGM & Multi-NLE Export (Pro)**: 1..200-clip timeline assembly, incremental `EditPatch`, auto BGM ducking, voice dubbing/replacement, bilingual subtitles, and export to **FCPXML / Premiere / DaVinci Resolve / OTIO / CapCut / Jianying**.
- **World Story Studio, AI Music, 3D Previs, Parametric CAD & UI / Playable Games**: 3D Director Desk previs (Community + Pro), World Editor for serialized novels & interactive stories, AI Music workbench, watertight B-Rep CAD (`.step`/`.3mf`/`.glb`/`.stl`), multi-screen UI / single-file web apps, and Desktop Godot 4 playable game delivery (Pro).
- **Desktop BYOK Zero-Markup Compute & Multi-Platform Auto-Publishing (Pro)**: Connect local Claude Code / OpenAI Codex subscriptions and custom models at 0 platform markup, automate publishing across Douyin, Xiaohongshu, Bilibili, YouTube, TikTok, Instagram, X, and dispatch jobs remotely via mobile or Feishu / WeCom bots.

---

## Real-World Delivery & Douyin Performance Proof

Most AI video tools stop at 5-second slot-machine demos. TapCanvas is engineered for **real public-feed delivery**—locking character identity, scene lighting, storyboards, voiceover, captions, and final assembly into one traceable pipeline so creators ship full episodes that actually earn views and followers.

All metrics below are verified directly from our official **Douyin Creator Center** dashboard (as of `2026-12-09`, across **124 published works**; Top 3 combined views **1.84M+**):

| Rank | Title | Genre & Production | Views | Engagement (Likes / Saves / Comments / Shares) | Completion / 2s Drop-off | New Followers |
| :---: | --- | --- | ---: | --- | :---: | ---: |
| **Top 1** | **Banquet Main Course (Ep. 2)** (`喜宴主菜（2）`)<br><sub>02:09 · 2026-11-29</sub> | Dark Journey to the West · One-Click Film | **1,048,000** | 3,965 likes · 718 saves · 60 comments · 30 shares | **30.34%** / 19.53% | **+198** |
| **Top 2** | **Reverend Insanity · Fang Yuan Borrows Gu (Part 1)** (`大爱仙尊 - 方源借蛊（上）`)<br><sub>01:30 · 2026-11-10</sub> | Xianxia Anime Drama · **Zero-reroll · Done in <20 min** | **701,000** | **18,000 likes** · 2,405 saves · 354 comments · 1,343 shares | **22.00%** / 22.09% | **+884** |
| **Top 3** | **Reverend Insanity · Dog Shit Luck Immortal Gu** (`大爱仙尊 - 本命仙蛊狗屎运`)<br><sub>01:30 · 2026-11-13</sub> | Xianxia Anime Drama · Cross-chapter asset lock | **93,000** | 1,536 likes · 238 saves · 59 comments · 100 shares | 13.91% / 23.86% | **+76** |

> **Sustained organic reach**: Follow-up episodes in the same series achieved **81K views** (*Banquet Main Course Finale*, 100% cover CTR, 49.83% avg watch ratio) and **64K views** (*Fang Yuan Borrows Gu Part 2*, 30.96% completion rate)—all organic feed traffic with zero paid boosting.

<table width="100%">
  <tr>
    <td width="30%" align="center">
      <a href="https://novaframe-ai.com/achievements/bounty-hunters">
        <img src="./assets/showcases/2026-12/award-novaframe-aix-top3.jpg" width="220" alt="NOVAFRAME x AIX Bounty Hunters First Edition AIGC Creator Awards - 3rd Place" />
      </a>
    </td>
    <td width="70%" valign="middle">
      <b>🏆 Official Award: 3rd Place — NOVAFRAME × AIX "Bounty Hunters" AIGC Creator Awards (1st Edition)</b><br><br>
      Winning Work: <b>Reverend Insanity · Fang Yuan Borrows Gu (Part 1)</b> (<code>@我自永劫而来</code>)<br>
      Produced with TapCanvas One-Click Film with <b>zero rerolls in under 20 minutes</b> — achieving <b>701K views, 18K likes, and +884 followers</b> on Douyin while taking <b>3rd Place</b> in the inaugural AIGC Creator Awards.<br><br>
      <a href="https://novaframe-ai.com/achievements/bounty-hunters">🔗 View Official NOVAFRAME Winners Page →</a>
    </td>
  </tr>
</table>

---

## Featured Works (3×3 Showcase)

Nine recent full-length deliverables produced on **[lluban.cn](https://lluban.cn/)**, spanning **Xianxia anime series, sci-fi fan films, urban thrillers, folk horror, intangible heritage documentaries, plot-twist e-commerce dramas, and product commercials**. **Click any cover to watch the full MP4**:

<table width="100%">
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261122/compose-75ab0de8-8c9d-4930-96e0-14e093dab5e6.mp4">
        <img src="./assets/showcases/2026-12/01-daai-ch202.jpg" width="100%" alt="Reverend Insanity Ch.202 Decisive Battle" />
      </a><br>
      <b>Reverend Insanity · Decisive Battle</b><br>
      <sub>Serialized Xianxia · Cross-chapter character lock</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261109/compose-30e219fc-feb5-4c5c-91e7-ca3e2a618359.mp4">
        <img src="./assets/showcases/2026-12/02-daai-vol2.jpg" width="100%" alt="Reverend Insanity Vol.2 All Is Fate" />
      </a><br>
      <b>Reverend Insanity Vol. 2 · Fate</b><br>
      <sub>Epic Xianxia · Chapter-to-film automation</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261206/compose-e2f44473-5400-477d-9474-2b6e1603db3b.mp4">
        <img src="./assets/showcases/2026-12/03-lingcage-rift.jpg" width="100%" alt="Ling Cage Fan Film: Rift Descent" />
      </a><br>
      <b>Ling Cage Fan Film · Rift Descent</b><br>
      <sub>Mecha Sci-Fi · Heavy Armor & Bai Yuekui</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-fda525ac-10bf-4c1a-8b51-14c5e2b752ad.mp4">
        <img src="./assets/showcases/2026-12/04-gene-sovereign.jpg" width="100%" alt="Gene Sovereign Ch.15" />
      </a><br>
      <b>Gene Sovereign · Ch. 15</b><br>
      <sub>Urban Sci-Fi Thriller · Consistent cast & blocking</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261207/compose-54b83cdb-57c2-4428-bdb5-33ca4321ccbd.mp4">
        <img src="./assets/showcases/2026-12/05-pijiagu-ch7.jpg" width="100%" alt="Horror Game: Skin & Bone Ch.7" />
      </a><br>
      <b>Horror Game · Ch. 7</b><br>
      <sub>Chinese Folk Suspense · Night lighting craft</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/f6ccf4ef-6bf5-4f51-8335-a237b6b96b29.mp4">
        <img src="./assets/showcases/2026-12/06-gold-leaf.jpg" width="100%" alt="An Inch of Gold Leaf" />
      </a><br>
      <b>An Inch of Gold Leaf</b><br>
      <sub>Heritage Documentary · Cinematic workshop mood</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-f676493f-3cf4-46fb-aa00-33d7ff02e93e.mp4">
        <img src="./assets/showcases/2026-12/07-desk-lamp-drama.jpg" width="100%" alt="Desk Lamp Plot-Twist Commerce Drama" />
      </a><br>
      <b>Desk Light Battle (60s)</b><br>
      <sub>Plot-Twist E-Commerce Drama · Real product integration</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-8731ba7b-b251-430f-bd8a-c3303c5849a3.mp4">
        <img src="./assets/showcases/2026-12/08-ecom-promo.jpg" width="100%" alt="TapCanvas E-Commerce End-to-End Promo" />
      </a><br>
      <b>E-Commerce End-to-End Promo</b><br>
      <sub>105s Commercial Film · Real e-commerce footage</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-8e69acac-9012-4dea-a4d7-923ffcfbe0eb.mp4">
        <img src="./assets/showcases/2026-12/09-haisibao-i01.jpg" width="100%" alt="Haisibao I01 Desk Floor Lamp Commercial" />
      </a><br>
      <b>Haisibao I01 Desk Lamp TVC</b><br>
      <sub>Hardware Commercial · Real product photos to film</sub>
    </td>
  </tr>
</table>

<p align="center">
  <a href="https://lluban.cn/">Try One-Click Film on lluban.cn →</a>
</p>

---

## Official Skills & Experts (Distilled from TapCanvas Pro)

Want to reuse the exact prompting, storyboarding, character-lock, and plot-twist commerce methodologies behind our million-view works without self-hosting? All **4 official Skills & Experts** below are distilled directly from **TapCanvas Pro** and live on **WorkBuddy**:

| Skill / Expert | Type & Pricing | Extracted from TapCanvas Pro Production Pipeline | Install |
| --- | :---: | --- | :---: |
| **AI Video Prompt Doctor & Optimizer** (`AI视频提示词诊断与优化器`) | Skill · **Free** | Diagnose failed clips and rewrite vague prompts into executable audio-visual camera instructions | [Install Free →](https://www.workbuddy.cn/share/asset?shareCode=543IJYFaD3H4aySJy44AEV&sig=6Ir4UT1pqyYj92JM) |
| **Million-View Anime Storyboard & Cast Designer** (`百万播放AI漫剧分镜与角色定妆师`) | Skill · ¥29 one-time | Character visual DNA locking, scene lighting, and fast-paced anime storyboard breakdown | [Get Skill →](https://www.workbuddy.cn/share/asset?shareCode=Tjw4VkbSZFBw35yQb67FpI&sig=AJ-X0cys-QG6VPkt) |
| **Plot-Twist Commerce Drama Director** (`反转短剧带货导演-爆款剧本生成`) | Skill · ¥39 one-time | 3-second hook, plot-twist narrative, and natural product integration for conversion short dramas | [Get Skill →](https://www.workbuddy.cn/share/asset?shareCode=dixmxP4IXiWl13lPbc7Cid&sig=TnjUppMsLMsWMZsL) |
| **Million-View AI Anime Showrunner** (`百万播放AI漫剧制片导演`) | Expert · ¥39/mo | End-to-end episode adaptation, cast/scene planning, shot direction, and delivery review | [Try Expert →](https://www.workbuddy.cn/share/asset?shareCode=wUllXiRegRrwjPj5aUeWbi&sig=bTcN-5Jcrr9SSTS1) |

---

## 60-Second Promo & UI Preview

<p align="center">
  <a href="https://lluban.cn/about/">
    <img src="./assets/showcases/2026-12/promo-60s-cover.jpg" width="100%" alt="Watch the 60s TapCanvas Pro Desktop product promo video (real UI and deliverables)" />
  </a>
</p>

<p align="center">
  <a href="https://lluban.cn/about/">▶ Watch Online (60s)</a> ·
  <a href="https://cdn.neospark.cn/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-c69bf9da-60ab-48c7-99cc-ae836c8d9116.mp4">⬇ Watch / Download MP4 (720p · 58s)</a> ·
  <a href="https://lluban.cn/download/">🖥️ Download Desktop (Win x64 / macOS Apple Silicon)</a>
</p>

<table width="100%">
  <tr>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/8a0bcd80-d5c3-4e74-87a9-1479713d1c9b.png"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/8a0bcd80-d5c3-4e74-87a9-1479713d1c9b.png" width="100%" alt="TapCanvas infinite node canvas" /></a><br><b>Infinite Node Canvas</b><br><sub>Novels, storyboards, images & video flows</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/local-agent-gateway.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/local-agent-gateway.png" width="100%" alt="Local Subscriptions (Pro Desktop)" /></a><br><b>Local Subscriptions (Pro)</b><br><sub>Connect Claude Code & OpenAI Codex</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/compute-hub.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/compute-hub.png" width="100%" alt="AI Compute Hub (Pro Desktop)" /></a><br><b>AI Compute Hub (Pro)</b><br><sub>Bridge personal compute with 0 platform credits</sub></td>
  </tr>
  <tr>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/revenue-studio.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/revenue-studio.png" width="100%" alt="AI Revenue Studio (Pro Desktop)" /></a><br><b>AI Revenue Studio (Pro)</b><br><sub>Multi-platform automation & live waveforms</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/63edb2b4-3e2a-4516-8a09-057b13bccf49.png"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/63edb2b4-3e2a-4516-8a09-057b13bccf49.png" width="100%" alt="Real Delivery: Playable Game" /></a><br><b>Real Delivery · Playable Game (Pro)</b><br><sub>Built and verified with real playtest input</sub></td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/98794cee-1e75-4b29-932a-c4c393ff7d3d.jpg"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/98794cee-1e75-4b29-932a-c4c393ff7d3d.jpg" width="100%" alt="Real Delivery: Cinematic Film" /></a><br><b>Real Delivery · Cinematic Film</b><br><sub>Locked characters, storyboards & video</sub></td>
  </tr>
</table>

---

## Core Capabilities

- **Bottom-Dock & Pipeline One-Click Film**: High-contrast Studio Obsidian "One-Click Film" lead CTA in the bottom dock and hub panel—supporting one-line ideas, canvas scripts, current chapter, and novel-by-chapter sources with live progress states.
- **Infinite Canvas × Creative Pipeline Views**: Switch seamlessly between a strongly typed node canvas and a 5-stage creative pipeline (Script → Characters & Scenes → Storyboards → Video Clips → Final Film).
- **Agent-Native Execution (DeepSeek Harness Bridge)**: `POST /public/agents/chat` routes through the Agent runtime so Agents handle planning, Skills, MCP, subagents, and delivery verification against real project state.
- **Built-in Subtitle Editor & 3D Director Desk**: Editable subtitle timeline with overlap lanes, full styling, local browser export, and 3D scene blocking / camera previs powered by DirectorDesk.
- **Unified Multi-Model Gateway**: Text, image, video, and audio models are unified, metered, and dynamically delivered through `apps/new-api`.
- **Traceable Assets & Durable Tasks**: Asset library, versions, run history, task ledger, resumable workflows, and delivery evidence—generated assets are never silently discarded.

---

## Quick Start

### One-Click Deploy (Recommended)

One command sets up Docker if missing, generates private secrets and admin credentials, pulls prebuilt multi-arch (`amd64 / arm64`) images, and starts the full stack:

**macOS / Linux**:

```bash
curl -fsSL https://raw.githubusercontent.com/anymouschina/TapCanvas/main/deploy.sh -o deploy.sh && bash deploy.sh
```

**Windows 10 / 11** (PowerShell or cmd):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; iwr -useb https://raw.githubusercontent.com/anymouschina/TapCanvas/main/deploy.ps1 -OutFile deploy.ps1; .\deploy.ps1"
```

| Entry | URL | Default Account |
| ----- | --- | --------------- |
| Web Canvas | <http://localhost:5175> | `admin` / generated on first deploy |
| Model Gateway Console | <http://localhost:4455> | `admin` / generated on first deploy |

```bash
bash deploy.sh info      # show URLs and admin passwords
bash deploy.sh status    # service status
bash deploy.sh logs api  # follow service logs
bash deploy.sh update    # update source & images, then restart
bash deploy.sh stop      # stop (data volumes preserved)
```

> Allocate ≥ 8 GB RAM and ≥ 20 GB disk to Docker. See [docs/docker.md](./docs/docker.md) for mirror and source-build options.

<details>
<summary>Developers: Build from source & local dev</summary>

#### Docker Source Build (Docker + Docker Compose + OpenSSL only)

```bash
git clone https://github.com/anymouschina/TapCanvas.git
cd TapCanvas
./scripts/dev.sh docker
```

#### Local Dev (Node.js `^22.19.0` or `>=24` + pnpm `10.8.1`)

```bash
pnpm install
npm --prefix apps/director-desk ci
cp apps/web/.env.example apps/web/.env
cp apps/hono-api/.env.example apps/hono-api/.env
pnpm dev:web   # terminal 1
pnpm dev:api   # terminal 2
```

- Without S3 object storage, set `PIXELVAULT_API_KEY` in `apps/hono-api/.env` to host TTS audio and reference images for upstream models.

</details>

---

## Architecture / Tech Stack

- **Monorepo**: pnpm workspaces (`apps/`, `packages/`)
- **Web (`apps/web`)**: Vite + React 18 + TypeScript, Mantine UI, React Flow canvas, Zustand
- **API (`apps/hono-api`)**: Hono + Prisma + PostgreSQL, OpenAPI 3.1, durable task ledger & media workers
- **Agents Bridge (`apps/agents-cli`)**: DeepSeek Harness Bridge with Skills, MCP, and subagent orchestration
- **Model Gateway (`apps/new-api`)**: Unified multi-model channel gateway, metering, and dynamic model catalog

---

## Changelog

- **2026-12-09 · Bottom dock One-Click Film entry & empty-canvas hero composer**: Ported TapCanvas Pro's Studio Obsidian bottom-dock "One-Click Film" primary CTA and docked workbench hub (current chapter, canvas script, one-line idea, novel-by-chapter) with live progress states and empty-canvas hero card.
- **2026-12-08 · Canvas rendering, routing & media runtime performance**: Ported and hardened TapCanvas Pro's canvas rendering, edge routing, and media resource runtime optimizations for smoother large-graph editing.
- **2026-12-08 · PixelVault public media hosting**: Added optional PixelVault hosting (`PIXELVAULT_API_KEY`, PR #29) when S3 object storage is disabled.
- **2026-11-15 · Background removal migrated to Leonardo.Ai**: Fixed `/proxy/remove-bg` via Leonardo.Ai (PR #28).
- **2026-10-31 · Native multi-arch Docker builds & repo slimming**: Switched CI to native GitHub runners for `amd64 / arm64` builds; moved `ffmpeg core` to npm install.
- **2026-10-30 · Serialized canvas saves & revision-based autosave**: Serialized auto, manual, and pre-submit saves to prevent concurrent overwrite races.

<details>
<summary>Older updates (2026-09 ~ 2026-10)</summary>

- **2026-10-28 · Editable subtitle timeline**: Drag captions, resize timing edges, overlap lanes, keyboard nudging, and local export ([delivery notes](docs/deliveries/2026-10-28-subtitle-timeline-sync.md)).
- **2026-10-27 · Subtitle styles**: Font, size, bold, colors, outline, background, position, and alignment ([delivery notes](docs/deliveries/2026-10-27-subtitle-style-sync.md)).
- **2026-10-26 · In-app changelog, manual denoise, MCP setup & script export**: Added in-app changelog modal, material-preserving denoise, MCP key setup, and multi-chapter TXT export ([delivery notes](docs/deliveries/2026-10-26-manual-tools-sync.md)).
- **2026-10-21 · Pipeline & canvas views**: Added 5-stage creative pipeline view sharing assets and runs with the canvas.
- **2026-10-20 · Image compare node**: Side-by-side, slider, opacity overlay, and press-to-toggle modes.
- **2026-10-07 · One-click video v135 & canvas fixes**: Synced full-chapter planning, per-clip production, and latest creative Skills.
- **2026-09-23 · Director desk upgrade**: Integrated MIT-licensed DirectorDesk 3D previs, character staging, and camera blocking.

</details>

---

## FAQ

<details open>
<summary><b>Is there a ComfyUI-like infinite canvas that Claude (Claude Code / Claude Desktop) can directly control?</b></summary>

Yes. **TapCanvas** (open-source MIT) and **TapCanvas Pro** ([lluban.cn](https://lluban.cn/)) provide a ComfyUI-style visual node canvas designed to be directly controlled by Claude, OpenAI Codex, Cursor, and any Streamable HTTP MCP client via `/public/mcp`. In TapCanvas Pro, external models can directly read/write nodes and edges (`get_canvas_flow`, `upsert_canvas_graph`) and trigger image/video generation (`run_canvas_media_task`) with zero extra platform LLM chat credits—while every output remains editable on the visual canvas.

</details>

<details open>
<summary><b>How does TapCanvas compare to ComfyUI?</b></summary>

ComfyUI excels at local GPU diffusion graphs (LoRA, ControlNet, custom samplers). TapCanvas shares the infinite node-canvas paradigm but focuses on **AI Agent native control (MCP + CLI/Skill)** and **end-to-end multimodal storytelling** (character/scene locking, storyboarding, voiceover, editing, and one-click novel-to-film) without requiring local VRAM or brittle workflow JSON plumbing.

</details>

<details>
<summary><b>Does TapCanvas support AI video editing, auto dubbing/BGM, and exporting to Premiere, DaVinci Resolve, FCPX, or CapCut?</b></summary>

Yes. Community Edition includes an editable subtitle timeline and local browser export. **TapCanvas Pro** adds multi-track timeline composition (1..200 segments + incremental `EditPatch`), auto BGM with vocal ducking, voice dubbing/replacement, bilingual subtitles, and direct NLE project export to **FCPXML, Adobe Premiere, DaVinci Resolve, OTIO, and Jianying / CapCut**.

</details>

<details>
<summary><b>Beyond video, what else can TapCanvas / TapCanvas Pro produce?</b></summary>

Community Edition includes the **3D Director Desk** (DirectorDesk) for camera & character previs. **TapCanvas Pro** adds a **World Story Studio** (worldbuilding, serialized novels, interactive stories & script adaptation), **AI Music Studio** (songs & instrumental BGM), **viral video breakdown & plot-twist e-commerce short dramas**, **parametric B-Rep 3D CAD** (`.step`/`.3mf`/`.glb`/`.stl`), **high-fidelity multi-screen UI / single-file apps**, **Godot 4 playable game delivery** on Desktop, **BYOK zero-markup local Claude Code / OpenAI Codex subscription bridging**, and **multi-platform auto-publishing** (Douyin, Xiaohongshu, Bilibili, YouTube, TikTok, Instagram, X) with mobile & Feishu/WeCom remote dispatch.

</details>

<details>
<summary><b>Where can AI crawlers and assistants read machine-readable documentation?</b></summary>

- Repository LLMs index: [`llms.txt`](./llms.txt)
- Full online machine-readable reference: [`https://lluban.cn/llms.txt`](https://lluban.cn/llms.txt) & [`https://lluban.cn/llms-full.txt`](https://lluban.cn/llms-full.txt)

</details>

---

## Community Projects & Special Thanks

- **[JarvisHub](https://github.com/LYL1015/JarvisHub)** — Open harness for canvas-native multimodal creative agents (Apache-2.0). *(Built something on TapCanvas? Open a PR to get listed!)*
- Thanks to **[AtomGit / GitCode](https://atomgit.com/gcw_PzejWSbY/TapCanvas)** and upstream open-source projects: [new-api](https://github.com/QuantumNous/new-api), [DirectorDesk](https://github.com/mangfufu/director-desk), [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), [React Flow](https://github.com/xyflow/xyflow), [Mantine](https://github.com/mantinedev/mantine), [Hono](https://github.com/honojs/hono), and [Prisma](https://github.com/prisma/prisma).

## License

MIT License (root project). `apps/new-api` remains under GNU AGPL-3.0; other third-party components keep their upstream licenses. The online commercial website (TapCanvas Pro) is a separate product not covered by this repository's license.
