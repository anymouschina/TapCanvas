# loopling (`loopling.ai`) channel

The loopling channel exposes the video models of [loopling.ai](https://loopling.ai/developers) through New API's standard OpenAI-compatible video endpoints (`ChannelTypeLoopling = 81`, `protocol: task.loopling`). Video only.

## Setup

1. Create a key at [loopling.ai/developers/keys](https://loopling.ai/developers/keys). Clips are paid from that account.
2. Add a channel of type `loopling` with that key, the default protocol `task.loopling` and the models you want. Leave the base URL empty: the adapter refuses any other host, so the key is only ever sent to `https://loopling.ai`.
3. Use one key per channel, and keep it on the same loopling account while clips are running: the gateway polls with the channel's key.
4. Price each model by resolution and duration in the gateway, as for other video models. The adapter adds no price of its own.

## Models

`pixverse-v7`, `omni-1.2-flash`, `seedance-2.6`, `seedance-2.6-flash`, `kling-4.5`, `kling-4.0`, `seedance-2.0-mini`, `happywan`, `magi-2.5`, `magi-2`, `seedance-2.5-flash`, `seedance-2.5`, `seedance-2.0`, `seedance-2.0-fast`

The live list, with each model's resolutions, durations, aspect ratios and reference limits, needs no key: `GET https://loopling.ai/v1/models`. Other model ids are forwarded as they are.

## Requests

Submit with `POST /v1/videos` and poll `GET /v1/videos/{task_id}`.

- `prompt`, `resolution`, `aspect_ratio`, `duration` (or `seconds`), `seed` and `metadata.generate_audio` are forwarded. A `size` such as `16:9` is read as the aspect ratio; a pixel size is refused unless `resolution` and `aspect_ratio` are sent too.
- `first_frame` / `last_frame`, `reference_images`, `reference_videos`, `reference_audios` and the roles in `metadata.content` map to loopling's fields of the same meaning.
- One image without a role is the first frame. Several, or one beside a video or audio, are references. `magi-2.5` and `magi-2` take references only.
- Media are public `http(s)` URLs. A `data:` URL or a multipart `input_reference` is uploaded to loopling first. `asset://` links of other vendors are refused.
- `negative_prompt` has no counterpart and is not sent.
- Every request carries `"metadata": {"client": "tapcanvas"}`, so loopling can tell which client it came from. Nothing about the user is sent.

## Errors and retries

- An error loopling returns itself, other than HTTP 409 or 500, is final and not charged, so the gateway may try another channel.
- When a submit ends without a clear answer (connection lost, HTTP 409 or 500, or a page that is not loopling's), the adapter repeats it twice under the same `Idempotency-Key`, which cannot start a second clip. If it is still unclear, the request fails with HTTP 504 and is not tried on another channel. The message names the key: check the loopling account before sending the clip again.
- `succeeded`, `failed` and `cancelled` end a task. loopling ends every clip itself by its `deadline_at`, usually within the hour, so the adapter sets no time limit. Keep `TASK_TIMEOUT_MINUTES` (24 hours by default) well above that.
- `usd_payg_charged` in the task data, when present, is what loopling charged for the clip. Failed clips are not charged.
