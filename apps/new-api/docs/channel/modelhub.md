# ModelHub (`modelhub.cc`) channel

The ModelHub channel exposes asynchronous video and image generation models served by [ModelHub](https://modelhub.cc/en/quick-start?utm_source=tapcanvas&utm_medium=oss_plugin) through New API's standard OpenAI-compatible contracts (`ChannelTypeModelHub = 79`).

- Default base URL: `https://modelhub.cc` (a trailing `/v1` is normalized automatically).
- Authentication: `Authorization: Bearer <API_KEY>` ([Quick Start / API Key (EN)](https://modelhub.cc/en/quick-start?utm_source=tapcanvas&utm_medium=oss_plugin) · [快速开始 (ZH)](https://modelhub.cc/quick-start?utm_source=tapcanvas&utm_medium=oss_plugin)).

## Live Model Catalog & Pricing (Unauthenticated)

Available route-group models, parameter schemas, and live unit pricing can be queried without authentication at:

```text
GET https://modelhub.cc/v1/models
GET https://modelhub.cc/api/pricing
```

Both adaptors forward any configured upstream model ID transparently so newly released catalog models work without code changes.

## Videos (`protocol: task.modelhub`)

Submit via `POST /v1/videos/generations` and poll via `GET /v1/videos/tasks/{task_id}`.

- Curated models: `seedance-2.6-flash`, `seedance-2.6`, `seedance-2.5-flash`, `seedance-2.5`, `seedance-2.0-mini`, `seedance-2.0-fast`, `seedance-2.0`, `kling-4.5-preview`, `happywan`, `happywan-prime`.
- Reference assets are mapped to ModelHub's numbered keys (`image_file_1..N`, `video_file_1..N`, `audio_file_1..N`).
- Mode handling:
  - `omni_reference`: default when reference media is supplied without explicit start/end keyframes (multi-image inputs never guess `first_last_frames` implicitly).
  - `first_last_frames`: selected when `functionMode` / `mode` is explicitly set to `first_last_frames`, when `start_frame` / `end_frame` is supplied, or for `kling-4.5-preview`.
- Explicit `generate_audio` booleans (including `false`) are preserved when provided in `metadata`.

## Images (`protocol: modelhub`)

- Text-to-image: `POST /v1/images/generations`
- Reference image composition / editing: `POST /v1/images/compositions` (selected automatically when reference `images` are supplied or when called through `/v1/images/edits`).
- Curated models: `seedream-5.5`, `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`, `gpt-image-2.5-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2`, `nano-banana-3`, `nano-banana-2`.
