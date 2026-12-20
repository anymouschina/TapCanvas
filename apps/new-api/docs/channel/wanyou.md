# WanYou API (`lxmone.xyz`) channel

The WanYou channel exposes image and asynchronous video models served by [`lxmone.xyz`](https://lxmone.xyz) through New API's standard OpenAI-compatible endpoints (`ChannelTypeWanYou = 78`).

Default base URL: `https://lxmone.xyz` (a trailing `/v1` is normalized automatically).

## Live Model Catalog

Available models are updated dynamically and can be queried without authentication at:

```text
GET https://lxmone.xyz/api/v1/docs/model-catalog
```

The adapters forward any configured upstream model ID transparently so newly released catalog models work without code changes.

## Images (`protocol: wanyou`)

- Text-to-image: `POST /v1/images/generations`
- Image editing: `POST /v1/images/edits` (supports both multipart uploads and JSON reference URLs)
- Curated models include `gpt-image-2`, `gpt-image-2.5`, `gpt-image-2.6`, `seedream-5.0-pro`, `nano-banana-3`, `grok-imagine-image-2.0`, and `Midjourney-v8.2`.

## Videos (`protocol: task.wanyou`)

Submit via `POST /v1/videos` (or `POST /v1/videos/generations` for Protocol B models) and poll via `GET /v1/videos/{task_id}`.

- **Seedance 2.5 native assets** (`seedance2.5-720s`, `seedance2.5-480s`, `seedance2.5-720c`): converts image/video/audio references (both HTTPS URLs and `data:...;base64,...` strings) into `assets` entries and ensures `@imageN` / `@videoN` / `@audioN` tags are referenced in the prompt.
- **Standard Protocol A** (`seedance-2.0`, `seedance-2.0-fast`, `seedance-2.5-flash`, `wan3.0-video`, `happywan`, `minimax-h3-8s`, `minimax-h3-15s`, `minimax-h3-30s`, `kling-4.5`, `pixverse-v7`, `muse2-video`, `gemini-omni-1.2-flash`, `grok-imagine-video-1.5`): forwards duration, aspect ratio, resolution, first/last frames, and multimodal reference arrays.
- **Protocol B** (`seedance-2-0-fast-hc`, `seedance-2-5-hc`, `minimax-h3-b`, `minimax-h3-c`): routes submission automatically to `POST /v1/videos/generations`.
