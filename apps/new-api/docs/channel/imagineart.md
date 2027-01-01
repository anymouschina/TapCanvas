# ImagineArt channel

The ImagineArt channel exposes ImagineArt image and video generation through New API's standard OpenAI-compatible endpoints (`ChannelTypeImagineArt = 82`). It is bring-your-own-key: nothing is enabled by default, and requests only go to ImagineArt when a channel is configured with a key.

- Default base URL: `https://api.imagine.art` (a trailing `/v1` is normalized automatically).
- Authentication: `Authorization: Bearer <API_KEY>`, with keys created at [platform.imagine.art](https://platform.imagine.art).
- The public model catalog, with each model's inputs, is at `GET https://api.imagine.art/v1/models` and needs no key. Model IDs from that catalog configured on the channel are forwarded even when they are not in the curated lists below; ImagineArt validates them.

Both kinds of generation are asynchronous upstream: submit, then poll `GET /v1/generations/{id}/status`. A failed generation surfaces as an error; there is no fallback to another model or channel. Reference media must be public https URLs.

## Images (`protocol: imagineart`)

Use `POST /v1/images/generations` (or `/v1/images/edits` with reference images). The adaptor submits to `POST /v1/image/generate`, polls the generation to completion, and returns the signed result URL in the usual OpenAI envelope, so signed URLs should be downloaded if they need to be kept.

- Curated models: `imagineart-2.0`, `imagineart-2.0-edit`, `imagineart-1.5-pro`, `imagineart-1.5`.
- `size` accepts an aspect ratio (`16:9`), a pixel size (mapped to the closest ratio the model accepts), or a size tier. `aspect_ratio` can also be sent directly.
- `imagineart-2.0-edit` takes 1 to 3 reference images (`images` or `image_urls`); the other curated models take none.
- `style` works on `imagineart-1.5` and `imagineart-1.5-pro` only.
- `n` must be 1 and `response_format` must be `url`; `quality`, `watermark`, and `mask` are rejected rather than ignored.

## Videos (`protocol: task.imagineart`)

Use `POST /v1/videos` and poll with the returned public task ID at `GET /v1/videos/{task_id}`. The adaptor submits to `POST /v1/video/generate`.

- Curated models: `happy-wan` (text to video), `happy-wan-frames` (first frame, optional last frame), `happy-wan-references` (reference images, videos, and audios), and `imagineart-frame-1.0` (one image plus one audio track).
- HappyWan models take `duration` from 2 to 45 seconds, `resolution` of `480P`, `720P`, or `1080P`, an `aspect_ratio`, and `generate_audio` in `metadata` (an explicit `false` is preserved). Frames keep their roles: `start_frame`/`end_frame`, or `metadata.content` entries with `first_frame`/`last_frame` roles, are never treated as references.
- `imagineart-frame-1.0` requires `image_url`, `audio_url`, and a `resolution` of `480p` or `720p`; the clip follows the audio, so `duration` and `aspect_ratio` are rejected.
- A submit whose outcome is unknown (lost connection, 5xx other than 503, unreadable reply) ends as 504, the status the relay never retries, so a paid generation is not submitted twice.
