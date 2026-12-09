<p align="center">
  <img src="./apps/web/public/tapcanvas-app-icon.svg" width="128" alt="TapCanvas" />
</p>

<p align="center">
  Agent-native infinite canvas for AI film, anime drama, multimodal production, and autonomous delivery
</p>

<p align="center">
  <a href="https://github.com/anymouschina/TapCanvas/stargazers"><img src="https://img.shields.io/github/stars/anymouschina/TapCanvas?style=flat-square" alt="GitHub Stars" /></a>
  <a href="https://atomgit.com/gcw_PzejWSbY/TapCanvas" target="_blank" rel="noopener noreferrer"><img src="https://atomgit.com/gcw_PzejWSbY/TapCanvas/star/badge.svg" alt="AtomGit Star" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/pnpm-10.8.1-f69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm 10.8.1" />
</p>

<p align="center">
  <a href="#real-world-delivery--douyin-performance-proof">Real Performance Data</a> ·
  <a href="#featured-works-33-showcase">9-Grid Showcase</a> ·
  <a href="https://lluban.cn/">Try Online (TapCanvas Pro)</a> ·
  <a href="https://lluban.cn/download/">Download Desktop (Win / macOS)</a> ·
  <a href="./README.md">中文</a>
</p>

# TapCanvas

TapCanvas is an **Agent-native infinite canvas workspace** for multimodal content creation and end-to-end production. It brings prompts, novel chapters, character & scene assets, storyboards, voiceover, video generation, and final film assembly into one traceable workflow where Agents inspect real project state, invoke Skills and tools, and deliver verifiable results.

In the commercial **TapCanvas Pro ([lluban.cn](https://lluban.cn/))**, the native Desktop App (Windows x64 & macOS Apple Silicon) extends the cloud canvas into local productivity: connect your own Claude Code / OpenAI Codex subscriptions directly, bridge personal external membership compute into the canvas with **0 platform credits** via AI Compute Hub, run **17 verifiable end-to-end local SOP engines** (from playable games with real playtest verification to character-locked cinematic films), and orchestrate multi-platform publishing with real-time waveform tracking in AI Revenue Studio.

> **Edition Boundary:** This repository is **TapCanvas Community Edition (MIT)** — self-hosted infinite canvas, creative pipeline, Agent Bridge, and multi-model gateway without SMS auth or online billing (configure your own model channels). TapCanvas Pro Online & Desktop ([lluban.cn](https://lluban.cn/)) are separate commercial products with different features, bundled desktop plugins, and terms.

<p align="center">
  <a href="https://lluban.cn/">
    <img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/workbench-home.png" width="100%" alt="TapCanvas Studio Obsidian main workbench: chat entry, quick creation workflows, and workspace" />
  </a>
</p>

## Sponsors & Support

**TapCanvas × 即刻AI (Jike AI) — official-channel video models from 50% of the official price**

Thanks to [即刻AI](https://magic666.top/register?aff=rgj2) for sponsoring TapCanvas!

- 🎬 **Focused on official-channel video**: per the platform, video generation models are reached through official channels.
- 💰 **As low as 50% of the official price**: exact discounts, available models and billing rules are defined on the [即刻AI](https://magic666.top/register?aff=rgj2) site.
- 🧩 **How to connect**: register at 即刻AI, get a key, then add a channel in the Luban API gateway (`apps/new-api`) admin console with your own key and the video models you need. The repository ships no private credentials.

👉 [Register 即刻AI via the referral link](https://magic666.top/register?aff=rgj2)

> Sponsors have no say in code or roadmap decisions. The links above are referral links; registration and usage are governed by the platform's own terms.

## Product Promo Video: TapCanvas Pro Desktop & Infinite Canvas (60s)

**Turn your computer into an AI super-workbench that creates and delivers 24/7.**

Built entirely from real product footage and real deliverables, this 60-second showcase walks through the complete workflow: **Chat-first Workbench → Infinite Node Canvas → Local Subscription Direct Connect (Claude Code / OpenAI Codex) & 0-Platform-Credit External Compute Hub → 17 Verifiable Delivery Engines (Playable Games & Cinematic Films) → Multi-Platform Automated Publishing with Live Waveform Tracking**.

<p align="center">
  <a href="https://lluban.cn/about/">
    <img src="https://cdn.neospark.cn/new-api/image/0c/0c03bce562005f07a61c6c2e68b311b2cf7a7277049579629e41a48050181167.png" width="100%" alt="Watch the 60s TapCanvas Pro Desktop product promo video (real UI and deliverables)" />
  </a>
</p>

<p align="center">
  <a href="https://lluban.cn/about/">▶ Watch the 60s Promo Online</a> ·
  <a href="https://cdn.neospark.cn/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-c69bf9da-60ab-48c7-99cc-ae836c8d9116.mp4">⬇ Watch / Download Promo Video (MP4 · 720p · 58s)</a> ·
  <a href="https://lluban.cn/download/">🖥️ Download TapCanvas Pro Desktop (Win x64 / macOS Apple Silicon)</a>
</p>

### Latest UI & Real Deliverables

<table width="100%">
  <tr>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/8a0bcd80-d5c3-4e74-87a9-1479713d1c9b.png"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/8a0bcd80-d5c3-4e74-87a9-1479713d1c9b.png" width="100%" alt="TapCanvas infinite node canvas" /></a><br><b>Infinite Node Canvas</b><br>Novels, storyboards, images & video flows</td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/local-agent-gateway.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/local-agent-gateway.png" width="100%" alt="TapCanvas Pro Desktop local Agent subscription gateway" /></a><br><b>Local Subscriptions (Pro Desktop)</b><br>Connect Claude Code & OpenAI Codex directly</td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/compute-hub.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/compute-hub.png" width="100%" alt="TapCanvas Pro AI Compute Hub with 0 platform credits" /></a><br><b>AI Compute Hub (Pro Desktop)</b><br>Bridge personal compute with 0 platform credits</td>
  </tr>
  <tr>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/revenue-studio.png"><img src="https://cdn.neospark.cn/releases/desktop/screenshots/v0.1.2/revenue-studio.png" width="100%" alt="TapCanvas Pro AI Revenue Studio waveform pipeline" /></a><br><b>AI Revenue Studio (Pro Desktop)</b><br>Multi-platform automation & live waveforms</td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/63edb2b4-3e2a-4516-8a09-057b13bccf49.png"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/63edb2b4-3e2a-4516-8a09-057b13bccf49.png" width="100%" alt="Playable game delivered and verified by TapCanvas Pro Desktop" /></a><br><b>Real Delivery · Playable Game</b><br>Built and verified with real playtest input</td>
    <td width="33%" align="center"><a href="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/98794cee-1e75-4b29-932a-c4c393ff7d3d.jpg"><img src="https://cdn.neospark.cn/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/98794cee-1e75-4b29-932a-c4c393ff7d3d.jpg" width="100%" alt="Character-locked cinematic storyboard and film output" /></a><br><b>Real Delivery · Cinematic Film</b><br>Locked characters, storyboards & video</td>
  </tr>
</table>

> The promo video and Pro Desktop features above showcase **TapCanvas Pro Online & Desktop**. For the Community Edition's self-hosted workflow entry points and model configuration, see [Current architecture](./README.md#当前架构) and [Quick Start](#quick-start).

## Real-World Delivery & Douyin Performance Proof

Most AI video tools stop at 5-second slot-machine demos. TapCanvas is engineered for **real public-feed delivery**—locking character identity, scene lighting, storyboards, voiceover, captions, and final assembly into one traceable pipeline so creators ship full episodes that actually earn views and followers.

All metrics below are verified directly from our official **Douyin Creator Center** dashboard (as of `2026-12-09`, across **124 published works**; Top 3 combined views **1.84M+**):

| Rank | Title | Genre & Production | Views | Engagement (Likes / Saves / Comments / Shares) | Completion / 2s Drop-off | New Followers |
| :---: | --- | --- | ---: | --- | :---: | ---: |
| **Top 1** | **Banquet Main Course (Ep. 2)** (`喜宴主菜（2）`)<br><sub>02:09 · 2026-11-29</sub> | Dark Journey to the West · One-Click Film | **1,048,000** | 3,965 likes · 718 saves · 60 comments · 30 shares | **30.34%** / 19.53% | **+198** |
| **Top 2** | **Reverend Insanity · Fang Yuan Borrows Gu (Part 1)** (`大爱仙尊 - 方源借蛊（上）`)<br><sub>01:30 · 2026-11-10</sub> | Xianxia Anime Drama · **Zero-reroll · Done in <20 min** | **701,000** | **18,000 likes** · 2,405 saves · 354 comments · 1,343 shares | **22.00%** / 22.09% | **+884** |
| **Top 3** | **Reverend Insanity · Dog Shit Luck Immortal Gu** (`大爱仙尊 - 本命仙蛊狗屎运`)<br><sub>01:30 · 2026-11-13</sub> | Xianxia Anime Drama · Cross-chapter asset lock | **93,000** | 1,536 likes · 238 saves · 59 comments · 100 shares | 13.91% / 23.86% | **+76** |

> **Sustained organic reach**: Follow-up episodes in the same series achieved **81K views** (*Banquet Main Course Finale*, 100% cover CTR, 49.83% avg watch ratio) and **64K views** (*Fang Yuan Borrows Gu Part 2*, 30.96% completion rate)—all organic feed traffic with zero paid boosting.

## Featured Works (3×3 Showcase)

Nine recent full-length deliverables produced on **[lluban.cn](https://lluban.cn/)**, spanning **Xianxia anime series, sci-fi fan films, urban thrillers, folk horror, intangible heritage documentaries, plot-twist e-commerce dramas, and product commercials**. **Click any cover to watch the full MP4**:

<table width="100%">
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261122/compose-75ab0de8-8c9d-4930-96e0-14e093dab5e6.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/fe/fe43adc5534c31a9af4facfe401839b759a2318c8ec2f2a1b411a5afc520358f.png" width="100%" alt="Reverend Insanity Ch.202 Decisive Battle" />
      </a><br>
      <b>Reverend Insanity · Decisive Battle</b><br>
      <sub>Serialized Xianxia · Cross-chapter character lock</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261109/compose-30e219fc-feb5-4c5c-91e7-ca3e2a618359.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/66/660e44a69e42a2bb93bb7caeacf923ea85b11eaae1bfc7f305bc654514478059.png" width="100%" alt="Reverend Insanity Vol.2 All Is Fate" />
      </a><br>
      <b>Reverend Insanity Vol. 2 · Fate</b><br>
      <sub>Epic Xianxia · Chapter-to-film automation</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261206/compose-e2f44473-5400-477d-9474-2b6e1603db3b.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/e0/e0c3ded5e95a5e8b3ed894022cf70a9816053c22932cbd05d5dd051d9cfb18ff.png" width="100%" alt="Ling Cage Fan Film: Rift Descent" />
      </a><br>
      <b>Ling Cage Fan Film · Rift Descent</b><br>
      <sub>Mecha Sci-Fi · Heavy Armor & Bai Yuekui</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-fda525ac-10bf-4c1a-8b51-14c5e2b752ad.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/37/377c2643834585d58fce2eebf364ee649a3d3708d4ef65bee4a5099c9069c4f1.png" width="100%" alt="Gene Sovereign Ch.15" />
      </a><br>
      <b>Gene Sovereign · Ch. 15</b><br>
      <sub>Urban Sci-Fi Thriller · Consistent cast & blocking</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261207/compose-54b83cdb-57c2-4428-bdb5-33ca4321ccbd.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/6b/6bb82ee3074a85ddebafe34e680c605973cff9803010162d33be5e6524061e74.png" width="100%" alt="Horror Game: Skin & Bone Ch.7" />
      </a><br>
      <b>Horror Game · Ch. 7</b><br>
      <sub>Chinese Folk Suspense · Night lighting craft</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/f6ccf4ef-6bf5-4f51-8335-a237b6b96b29.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/19/19decef36fa8b7b6535788269e9fb82e862eaff12507e8fefea73859d9db77e9.png" width="100%" alt="An Inch of Gold Leaf" />
      </a><br>
      <b>An Inch of Gold Leaf</b><br>
      <sub>Heritage Documentary · Cinematic workshop mood</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-f676493f-3cf4-46fb-aa00-33d7ff02e93e.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/bd/bde55e30603fa254f110af27dd7eb90d37a96c7a96c4c55260aff166f855c50a.png" width="100%" alt="Desk Lamp Plot-Twist Commerce Drama" />
      </a><br>
      <b>Desk Light Battle (60s)</b><br>
      <sub>Plot-Twist E-Commerce Drama · Real product integration</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-8731ba7b-b251-430f-bd8a-c3303c5849a3.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/dc/dc106d5550bd9ef6c2948f1f4e2d03b443c693aa5779037c003bd6786e033d5b.png" width="100%" alt="TapCanvas E-Commerce End-to-End Promo" />
      </a><br>
      <b>E-Commerce End-to-End Promo</b><br>
      <sub>105s Commercial Film · Real e-commerce footage</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/gen/videos/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/compose-8e69acac-9012-4dea-a4d7-923ffcfbe0eb.mp4">
        <img src="https://xiangyuhuabu.oss-accelerate.aliyuncs.com/uploads/user/phone_11dd9f14a3c25ed8947cd76e12fdc0123ea17f972ad99cf25d4d4abcdfda2272/20261208/97119d6c-bd3f-4522-b718-31db525c6494.jpg" width="100%" alt="Haisibao I01 Desk Floor Lamp Commercial" />
      </a><br>
      <b>Haisibao I01 Desk Lamp TVC</b><br>
      <sub>Hardware Commercial · Real product photos to film</sub>
    </td>
  </tr>
</table>

<p align="center">
  <a href="https://lluban.cn/">Try One-Click Film on lluban.cn →</a>
</p>

## Changelog

The latest 10 entries are shown below; expand the older updates for more history.

- **2026-10-28 · Editable subtitle timeline**: Move captions, drag either edge to adjust timing, view overlaps in separate lanes, and click a caption to seek and select its text. Keyboard adjustments are supported. Timing is saved with the node, repeated video instances can be edited independently, and preview and local export display all overlapping captions. Split-clip export now uses the correct original-source offsets. Existing recognition and styles are retained. See [delivery notes](docs/deliveries/2026-10-28-subtitle-timeline-sync.md) for usage and validation boundaries.

- **2026-10-27 · Subtitle styles**: The video composition editor now offers font family, size, bold, text and outline colors, outline width, background color and opacity, position, alignment and vertical margins. Styles are saved with the node and restored when reopening the editor. Preview and browser-local export share the subtitle renderer. This entry covers subtitle styles; editable timing tracks followed on October 28. See [delivery notes](docs/deliveries/2026-10-27-subtitle-style-sync.md) for implementation and validation boundaries.

- **2026-10-26 · In-app changelog**: Ported Pro's lightweight dialog. Open “更新日志” from the portal header to review implemented Community Edition features and update dates. New entries display an unread indicator; opening the content records them as read locally, with visible storage errors. Close and reopen it at any time. Entries follow this repository's README and delivery notes. See [sync notes](docs/deliveries/2026-10-26-changelog-sync.md) for source and validation boundaries.

- **2026-10-26 · Manual denoise, MCP assistant setup and script export**: Three independent features ported while keeping the community DSH Harness. Manual denoise preserves materials and isolates project style without forcing render styles or promising 8K. MCP setup issues a dedicated key and a copyable assistant prompt; closing the dialog clears the in-memory credential. Select chapters with saved per-clip prompts and export a TXT in chapter/clip order without generating or rewriting scripts.

  Review fixes: exports now share source-book ordering with the chapter list. Added denoise execution and MCP route authorization coverage; 96 targeted tests and the Web type check pass. The full API type check still reports errors in other files. No real generation tasks or external client end-to-end acceptance were performed.

  These are **actual Pro UI reference screenshots from lluban.cn**, not community deployment acceptance. No keys were issued or generation tasks submitted. Surrounding Pro membership/batch-production features are outside this port. The live toolbar currently hides the denoise entry, so no denoise screenshot is claimed. See [delivery notes](docs/deliveries/2026-10-26-manual-tools-sync.md).

  <table width="100%"><tr>
    <td width="50%"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-25-mcp-agent-connect-lluban.png"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-25-mcp-agent-connect-lluban.png" alt="Actual lluban.cn MCP setup dialog before key creation" width="100%"></a></td>
    <td width="50%"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-26-script-export-lluban.png"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-26-script-export-lluban.png" alt="Actual lluban.cn chapter script export selector" width="100%"></a></td>
  </tr></table>

- **2026-10-21 · Pipeline and canvas views**: Switch between a creative pipeline and the node canvas for the same project. Five stages—story and script, characters and scenes, storyboard design, video clips, and final film—show existing content, generation status and errors. Storyboards and clips are grouped by scene, with asset filters and media previews. Select a chapter or source text to launch the one-click video workflow, or generate individual items and unfinished assets in the current stage through the canvas execution and prerequisite-asset path.

  Screenshots from the same TapCanvasPro project; click a thumbnail for the full image. **The Community Edition currently runs one chapter at a time. Pro membership tiers, multi-chapter / whole-book batches and the additional specification selectors have not been ported.** The final-film screenshot shows its pending state.

  <table width="100%">
    <tr>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-film-chapter-selection.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-film-chapter-selection.jpg" alt="Chapter selection (Pro reference)" width="100%"></a><br>Chapter selection (Pro reference)</td>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-film-options.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-film-options.jpg" alt="Film options (Pro reference)" width="100%"></a><br>Film options (Pro reference)</td>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-script.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-script.jpg" alt="Story and script" width="100%"></a><br>Story and script</td>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-overview.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-overview.jpg" alt="Characters and scenes" width="100%"></a><br>Characters and scenes</td>
    </tr>
    <tr>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-storyboard.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-storyboard.jpg" alt="Storyboard design" width="100%"></a><br>Storyboard design</td>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-clips.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-clips.jpg" alt="Video clips" width="100%"></a><br>Video clips</td>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-delivery.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-pipeline-delivery.jpg" alt="Final film (pending)" width="100%"></a><br>Final film (pending)</td>
      <td width="25%" align="center"><a href="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-canvas-pipeline-switch.jpg"><img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-21-canvas-pipeline-switch.jpg" alt="Node canvas" width="100%"></a><br>Node canvas</td>
    </tr>
  </table>

- **2026-10-20 · Image compare node**: New canvas node for comparing images side by side, with a draggable slider, an opacity overlay, or press-to-toggle. Add it from the add-node panel or the context menu, or select two image nodes and click "图片对比" to create and connect it automatically. It follows upstream images live and saves the mode, split position, opacity and size with the node.

  <img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-20-image-compare-overview.jpg" alt="Compare node created from two selected images (side-by-side mode)" width="100%">
  <img src="https://file.beqlee.icu/tapcanvas-repo/assets/changelog/2026-10-20-image-compare-slider.jpg" alt="Compare node in slider mode" width="60%">

- **2026-10-11 · Factory / Droid account pools**: Ported TapCanvasPro's Droid channel and account management, including key import, account controls and tests, Standard / Core usage windows, subscription details, and same-pool retries after quota rejection. A deployment SQL patch seeds a disabled, empty pool; configure your own keys, model protocols and pricing before enabling it. See [Droid setup](apps/new-api/docs/channel/droid.md).
- **2026-10-07 · One-click video v135**: Synced full-chapter story and timeline planning, asset creation, per-clip prompts and media production, and the latest creative Skills. The editor and executor share the workflow definition and continue to use the Community Edition's DeepSeek Harness Bridge. Added the v135 system workflow release while preserving execution history and generated assets.
- **2026-10-07 · Canvas fixes**: Copying nodes and groups preserves assets and prompts, isolates execution identities and remaps references. Fixed missing assets from visual groups in group downloads.
- **2026-09-23 · Director desk upgrade**: Synced TapCanvasPro's standalone director desk, based on [DirectorDesk](https://github.com/mangfufu/director-desk), for 3D scene blocking, character staging and camera previs. Connected TapCanvas AI chat, tool relay and reference-video export to the canvas, replaced the previous embedded implementation, and added MIT attribution. Web development and production builds now build the director desk automatically; install its standalone dependencies before first use.

<details>
<summary>Older updates (13 entries)</summary>

- **2026-09-21 · Agent configuration updates**: Added one-click update and replacement for installed workflows after checks pass, retaining their existing scope and confirmed replacement or parallel relationships, along with version history, executions and generated assets.

- **2026-09-21 · Conflict checks**: Shared workflow tools or output formats are now informational rather than forcing a choice. Agents still assess responsibility conflicts; blocking errors and version races are reported explicitly.

- **2026-09-21 · Configuration list fix**: Aligned frontend and backend update-time and first-load-time contracts to fix Agent configuration lists failing to load when time fields were missing. All 94 related configuration-update tests passed.
- **2026-09-21**: Reorganized the project documentation and removed outdated deadlines and capability-completion checklists.

- **2026-09-20**: Synced the v90 video production workflow with the DeepSeek Harness runtime. Unified canvas generation actions through the main AI chat and fixed model propagation for chapter asset and design actions, plus local login sessions.
- **2026-09-16**: Added the AtomGit badge, project acknowledgments and contributor information.
- **2026-09-11**: Expanded HeyRoute channels and models, with separate per-channel text, image and video pricing.
- **2026-09-10**: Added HeyRoute channels, the referral registration link and an API key application entry.
- **2026-09-08**: Updated the one-click video implementation and supporting Skills.
- **2026-09-06**: Restored Agent execution-result previews.
- **2026-09-05**: Added Agnes image and video channels, improved model parameter contracts and GPT Image 2 request validation, and fixed video-duration pricing ranges and free reference-image quota calculation.
- **2026-09-04**: Corrected Agnes video generation requests to match the official API contract.
- **2026-09-03**: Improved Docker deployment and dependency builds, including Web and model-console builds inside containers and automatic local configuration and key initialization.

</details>

## Core Capabilities

- **Infinite Canvas**: Orchestrate scripts, character/scene assets, storyboards, images, videos, audio, subtitles, and reusable workflows with strongly typed nodes and edges.
- **Pipeline / Canvas Views**: Switch between a node canvas for editing dependencies and a creative pipeline for reviewing scripts, characters and scenes, storyboard designs, video clips, and final films. Both views share the same project content, assets, and execution records.
- **Agent-Native Execution**: `POST /public/agents/chat` routes through the DeepSeek Harness Bridge so Agents handle intent understanding, planning, Skills, subagents, and final delivery verification.
- **One-Click Video Entry**: Choose a chapter or source text in the pipeline and submit creative requirements through the text node's production flow. Configure available Agent, image, and video model channels and an installed workflow before running.
- **Multi-Model Gateway**: Text, image, video, and audio models are unified, metered, and dynamically delivered through the Luban API gateway (`apps/new-api`).

## HeyRoute referral credit

[Register through our HeyRoute referral link](https://heyroute.ai/r/c/ch_iiq2tvtmrc) to claim **$15 in credits** for Codex, Claude and Gemini chat and the platform's image generation services (eligibility and model availability are subject to HeyRoute's terms).

Seven built-in HeyRoute channels provide 31 models: 15 chat models (Claude, GPT, Grok, Gemini and Kimi), five image models and 11 video models (Grok, MiniMax H3 and Seedance), with per-channel pricing. In the new-api channel list or editor, click **Apply for API Key**, register through the link above, enter your own key and enable the desired channels. New channels start disabled with empty keys; upgrades preserve existing credentials and status. See the [initialization SQL](apps/new-api/patches/2026-09-11/004-expand-heyroute-channels.sql) and [integration notes](apps/new-api/docs/heyroute.md).

## Factory / Droid account pools

Factory / Droid management is built in, with key import and deduplication, per-account controls and tests, usage refresh, subscription details and key expiry. The deployment patch creates a disabled, empty pool. Add your own Factory keys in the gateway console, select models from the dynamic catalog, and configure explicit Droid protocol bindings and pricing before enabling the channel. Reapplying the patch preserves existing accounts and configuration. See [Droid setup](apps/new-api/docs/channel/droid.md).

## Quick Start

### One-click deploy (recommended)

One command, nothing to install first. If Docker is missing the script installs it (Docker Desktop on macOS, Docker Engine on Linux, WSL2 + Docker Desktop on Windows), then fetches the source, generates a private config with default admin accounts, pulls the prebuilt images (any service whose pull fails is built locally) and starts the whole stack.

**macOS / Linux**:

```bash
curl -fsSL https://raw.githubusercontent.com/anymouschina/TapCanvas/main/deploy.sh -o deploy.sh && bash deploy.sh
```

**Windows 10 / 11** (PowerShell or cmd):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; iwr -useb https://raw.githubusercontent.com/anymouschina/TapCanvas/main/deploy.ps1 -OutFile deploy.ps1; .\deploy.ps1"
```

The source goes to `./TapCanvas` (override with `TAPCANVAS_DIR`). In an existing clone, run `bash deploy.sh` from the repo root, or double-click `deploy.cmd` on Windows. A first-time WSL2 install on Windows needs a reboot; the deploy resumes automatically after you log back in.

When it finishes, the script prints the URLs and accounts and opens the browser:

| Entry | URL | Default account |
| ----- | --- | --------------- |
| Web canvas | <http://localhost:5175> | `admin` / random password generated on first deploy |
| Lluban API console | <http://localhost:4455> | `admin` / random password generated on first deploy |

Run `bash deploy.sh info` (Windows: `.\deploy.ps1 info`) to show them again. To choose the password on first deploy, set e.g. `TAPCANVAS_ADMIN_PASSWORD=your-pass bash deploy.sh`. Busy ports are shifted automatically and the real ports are printed. The Lluban channel (`lluban-recommended`) is built in and enabled, so you can start creating right after logging in; add your own keys under Channels in the Lluban API console for other models.

```bash
bash deploy.sh status    # service status
bash deploy.sh logs api  # follow one service's logs
bash deploy.sh update    # update source and images, then restart
bash deploy.sh stop      # stop (data volumes are kept)
bash deploy.sh info      # show URLs and accounts
```

On Windows replace `bash deploy.sh` with `.\deploy.ps1` or `deploy.cmd`. Give Docker at least 8 GB of memory and keep 20 GB of disk free. On restricted networks set `DOCKERHUB_REGISTRY` to a Docker Hub mirror; `TAPCANVAS_DEPLOY_MODE=build` builds every image from source instead.

### Local dev

```bash
# 1) Install deps
pnpm install
npm --prefix apps/director-desk ci

# 2) Configure env
cp apps/web/.env.example apps/web/.env
cp apps/hono-api/.env.example apps/hono-api/.env

# 3) Start (two terminals)
pnpm dev:web
pnpm dev:api
```

`pnpm install` now bootstraps the workspace and generates the Prisma client for `apps/hono-api` automatically. If your environment hits file watcher limits with `pnpm dev:api`, use `pnpm dev:api:stable`.

### Build the Docker stack from source

Needs only Docker, Docker Compose and OpenSSL on the host (no Node.js, pnpm, Bun or Go):

```bash
git clone https://github.com/anymouschina/TapCanvas.git
cd TapCanvas
./scripts/dev.sh docker
```

This generates `apps/hono-api/.env` with strong random secrets on first run, builds every image one at a time from the committed source, and starts Web (`http://localhost:5175`), API (`http://localhost:8788`) and the Lluban API console (`http://localhost:4455`). See [docs/docker.md](./docs/docker.md).

## Architecture / Tech Stack

- **Monorepo**: pnpm workspaces (`apps/`, `packages/`)
- **Web (`apps/web`)**: Vite + React 18 + TypeScript, Mantine UI, React Flow canvas, Zustand state
- **API (`apps/hono-api`)**: Hono + Prisma + PostgreSQL, OpenAPI 3.1 + request validation, durable task ledger & media workers
- **Agents Bridge (`apps/agents-cli`)**: DeepSeek Harness Bridge with Skills, MCP, and subagent execution
- **Model Gateway (`apps/new-api`)**: Unified multi-model channel gateway, metering, and dynamic model catalog
- **Storage**: S3-compatible optional for asset hosting; without object storage, PixelVault can optionally host the TTS output and reference images that upstream models fetch by URL (`PIXELVAULT_API_KEY`, see `apps/hono-api/.env.example`)

## Environment

- Web (Vite): `apps/web/.env*`
- API: `apps/hono-api/.env`
- Root `.env.example` is optional (scripts/tools only)

## Verify

- Web: `http://localhost:5175`
- API: `http://localhost:8788`
- Luban API Console: `http://localhost:4455`

## Docs

- `docs/README.md` (index)
- `docs/docker.md` (Docker)
- `docs/development.md` (local dev)
- `docs/INTELLIGENT_AI_IMPLEMENTATION.md` (AI tool contracts)
- `docs/AI_VIDEO_REALISM_GUIDE.md` (prompt tips)

## TODO / Roadmap

Features planned to be ported from TapCanvas Pro to the community edition:

The review lists **16 features independent of the Pro Agent kernel; F04, F06, F09, F10 and F13, plus F02's subtitle styles and editable timeline, are now implemented**. See [sync TODO](./TODO.md) for IDs, source evidence, existing community capabilities and adaptation boundaries. The original roadmap below is retained; video remake is outside this review's shortlist.

- [x] **Image compare node**: side-by-side / slider / overlay / toggle modes, reading images live from upstream nodes
- [ ] **Video remake**: paste a share link (e.g. Douyin) or upload a video to remake it
- [ ] **Creation composer**: new prompt box with @ asset mentions, attachments, canvas references and per-account model preferences
- [ ] **Video compose + AI subtitles**: subtitle styles, editable timing tracks and local export are ported; transitions and Pro server-side transcription remain pending
- [ ] **Media diagnostics API**: troubleshoot the media pipeline
- [x] **Changelog dialog (F13)**: open it manually from the portal header, with community updates, an unread indicator and local read state
- [ ] **Product & SEO pages**: public product overview pages and page metadata
- [ ] **parse-video service**: standalone Go service that resolves video links from multiple platforms
- [ ] **TapOps ops panel**: multi-node host metrics, logs and database inventory

Additional sync items (completed items checked; others await selection):

- [x] **F04 Material-preserving manual denoise**: remove forced render styles and unverified 8K claims, and show busy state
- [ ] **F05 Character portrait editing**: appearance/age variants, separate versions and canvas insertion
- [x] **F06 MCP setup through an AI assistant**: issue a dedicated key and copy a setup prompt
- [ ] **F07 CLI / Skill installation**: standalone platform commands, API calls, uploads and subscriptions without the Pro host worker
- [ ] **F08 Inspiration directions**: homepage suggestions, refresh and prompt insertion
- [x] **F09 Multi-chapter script export**: select chapters and export saved per-clip prompts as TXT
- [x] **F10 Canvas save coordination**: autosave, manual save and pre-submission save of the project canvas run through one serialized queue, and autosave is scheduled by content revision
- [ ] **F11 Dynamic model specifications**: capability fields, reference-image limits and media dimensions

## Built with TapCanvas

Open-source projects built on top of TapCanvas:

| Project | Description |
| --- | --- |
| [JarvisHub](https://github.com/LYL1015/JarvisHub) | An Open Harness for Canvas-Native Multimodal Creative Agents. Treats an editable canvas as shared project state between people and agents for long-horizon creative work (narrative media, interactive web dev, deck generation), with Skills / Memory / Subagents and a bundled Trace Viewer. Apache-2.0. |

> Built something on TapCanvas? Open a PR or issue to get listed here.

## Special Thanks

Thanks to the following platform and open-source projects — TapCanvas' hosting, promotion and implementation are built on them.

- **[即刻AI](https://magic666.top/register?aff=rgj2)** — sponsor of TapCanvas, focused on official-channel video models; see [Sponsors & Support](#sponsors--support).
- **[AtomGit](https://atomgit.com/gcw_PzejWSbY/TapCanvas) / GitCode** — code hosting, open-source community promotion and badge data; the link above is this project's AtomGit entry.

Upstream open-source projects:

| Project | Role in this repository |
| --- | --- |
| [new-api](https://github.com/QuantumNous/new-api) (upstream: [One API](https://github.com/songquanpeng/one-api)) | Source implementation of the `apps/new-api` model gateway: channel access, metering and model delivery |
| [DirectorDesk](https://github.com/mangfufu/director-desk) | MIT-licensed source of the `apps/director-desk` 3D previs, scene blocking, staging and camera tools |
| [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) | Official runtime, agent loop and tooling for the `apps/agents-cli` bridge |
| [React Flow](https://github.com/xyflow/xyflow) (`@xyflow/react`) | Node, handle and edge kernel of the infinite canvas |
| [Mantine](https://github.com/mantinedev/mantine) | Web UI components and theming |
| [Hono](https://github.com/honojs/hono) | Worker routing and OpenAPI layer of `apps/hono-api` |
| [Prisma](https://github.com/prisma/prisma) | Data models and database access |
| [Vite](https://github.com/vitejs/vite) / [Vitest](https://github.com/vitest-dev/vitest) | Web build and tests |
| [AI SDK](https://github.com/vercel/ai), [Zustand](https://github.com/pmndrs/zustand), [Tabler Icons](https://github.com/tabler/tabler-icons) | Model calls, frontend state management and icons |

Dependency versions follow `apps/*/package.json` and `pnpm-lock.yaml`; every third-party component keeps its own upstream license.

## Contributing

- Issues: https://github.com/anymouschina/TapCanvas/issues
- Discussions: https://github.com/anymouschina/TapCanvas/discussions

## License

MIT

This project has been forked as the TapCanvas **Community Edition**: only non-commercial capabilities will be updated going forward. From open source, for open source.

> **Disclaimer**: The online website is the TapCanvas **Commercial Edition**, which is a separate product from the Community Edition in this repository — they differ in features and scope of service. This license applies only to the code in this repository, not to the online website.
