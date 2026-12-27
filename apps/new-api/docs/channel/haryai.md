# HaryAI channel

The HaryAI channel (`ChannelTypeHaryAI = 79`) exposes the image and video models of [HaryAI](https://haryai.com), a third-party multi-model API gateway, through New API's standard OpenAI-compatible endpoints.

Default base URL: `https://api.haryai.com` (a trailing `/v1` is normalized automatically). Model names and limits: [image docs](https://haryai.com/en/docs/image), [video docs](https://haryai.com/en/docs/video), or `GET https://api.haryai.com/v1/models` with a key.

## Images (`protocol: haryai`)

Use `POST /v1/images/generations` or `POST /v1/images/edits`.

- `size` accepts pixels, or an aspect ratio together with `imageSize` / `resolution` (`1K`, `1.5K`, `2K`, `4K`). Nano Banana receives both; for Seedream and GPT-Image the adapter computes the pixels.
- JSON references (`image`, `images`) are passed to Seedream as they are. Nano Banana and GPT-Image take uploads only, so the adapter loads the references and sends them to `/v1/images/edits`.
- GPT-Image always answers with `b64_json`; `response_format` is not sent for it.

## Videos (`protocol: task.haryai`)

Submit with `POST /v1/videos` and poll with the returned public task ID at `GET /v1/videos/{task_id}`.

- Seedance (`doubao-…`, `dreamina-…`) and Kling use the ModelArk task format, HappyWan and Wan 3.0 the DashScope format.
- `duration` (or `seconds`) is required: without it the gateway holds the price of the model's longest clip.
- `start_frame` / `end_frame` are the first and last frame; `images`, `reference_videos` and `reference_audios` are references. `metadata.content` items keep their `role`. Kling takes frames only, so a single image without a role is its first frame.
- `metadata.generate_audio` (or `audio`), `metadata.watermark` and `seed` are passed on. HappyWan and Kling refuse `seed`.
- A submit is not retried when the task may already have been accepted (lost connection, 5xx, unreadable reply); it ends with status 504. 503 stays retryable.
- Drafts, editing or extending modes, callbacks and `negative_prompt` are not mapped.
