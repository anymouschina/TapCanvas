import { describe, expect, it, vi } from "vitest";

import type { WorkerEnv } from "../../types";
import {
	isPixelVaultCdnUrl,
	resolvePixelVaultConfig,
	resolvePublicMediaTarget,
	uploadToPixelVault,
} from "./pixelvault.client";

const config = { apiKey: "pv_live_test", apiBaseUrl: "https://api.pixelvault.dev" };

function jsonResponse(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});
}

describe("PixelVault config", () => {
	it("is absent unless PIXELVAULT_API_KEY is set", () => {
		expect(resolvePixelVaultConfig({} as WorkerEnv)).toBeNull();
		expect(resolvePublicMediaTarget({} as WorkerEnv)).toBeNull();
	});

	it("selects PixelVault when it is the only public media host", () => {
		expect(resolvePublicMediaTarget({ PIXELVAULT_API_KEY: "pv_live_test" } as WorkerEnv)).toEqual({
			kind: "pixelvault",
			config,
		});
	});

	it("rejects publishable keys, which cannot upload audio", () => {
		expect(() => resolvePixelVaultConfig({ PIXELVAULT_API_KEY: "pv_pub_abc" } as WorkerEnv)).toThrow(
			"PIXELVAULT_API_KEY must be a secret key",
		);
	});

	it("rejects a non-https API base and a base URL without a key", () => {
		expect(() =>
			resolvePixelVaultConfig({
				PIXELVAULT_API_KEY: "pv_live_test",
				PIXELVAULT_API_BASE_URL: "http://api.pixelvault.dev",
			} as WorkerEnv),
		).toThrow("must use https");
		expect(() =>
			resolvePixelVaultConfig({ PIXELVAULT_API_BASE_URL: "https://api.pixelvault.dev" } as WorkerEnv),
		).toThrow("PIXELVAULT_API_KEY is missing");
	});

	it("recognizes only the PixelVault CDN as already hosted", () => {
		expect(isPixelVaultCdnUrl("https://img.pixelvault.dev/proj_a/aud_b.mp3")).toBe(true);
		expect(isPixelVaultCdnUrl("https://img.pixelvault.dev.evil.test/a.png")).toBe(false);
		expect(isPixelVaultCdnUrl("http://127.0.0.1:8788/assets/local/a.png")).toBe(false);
	});
});

describe("uploadToPixelVault", () => {
	it("uploads audio as a raw body to /v1/audio", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			jsonResponse(201, { data: { id: "aud_1", url: "https://img.pixelvault.dev/proj_a/aud_1.mp3" } }),
		);
		const bytes = new Uint8Array([0xff, 0xfb, 0x90]);

		const result = await uploadToPixelVault({
			config,
			bytes,
			contentType: "audio/mpeg",
			filename: "line.mp3",
			fetch: fetchMock as unknown as typeof fetch,
		});

		expect(result).toEqual({ id: "aud_1", url: "https://img.pixelvault.dev/proj_a/aud_1.mp3" });
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe("https://api.pixelvault.dev/v1/audio");
		expect(init.method).toBe("POST");
		expect(init.headers).toMatchObject({
			Authorization: "Bearer pv_live_test",
			"Content-Type": "audio/mpeg",
			"X-PixelVault-Filename": "line.mp3",
		});
		expect(init.body).toBe(bytes);
	});

	it("uploads images as multipart to /v1/images", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			jsonResponse(201, { data: { id: "img_1", url: "https://img.pixelvault.dev/proj_a/img_1.png" } }),
		);

		await uploadToPixelVault({
			config,
			bytes: new Uint8Array([1, 2, 3]),
			contentType: "image/png",
			filename: "ref.png",
			fetch: fetchMock as unknown as typeof fetch,
		});

		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe("https://api.pixelvault.dev/v1/images");
		const file = (init.body as FormData).get("file");
		expect(file).toBeInstanceOf(Blob);
		expect((file as File).name).toBe("ref.png");
		expect((file as Blob).type).toBe("image/png");
		expect((file as Blob).size).toBe(3);
	});

	it("reports PixelVault's error code instead of returning a URL", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			jsonResponse(413, { error: { code: "file_too_large", message: "File exceeds 25 MB" } }),
		);

		await expect(
			uploadToPixelVault({
				config,
				bytes: new Uint8Array([1]),
				contentType: "audio/wav",
				filename: "long.wav",
				fetch: fetchMock as unknown as typeof fetch,
			}),
		).rejects.toMatchObject({
			code: "pixelvault_upload_failed",
			details: { httpStatus: 413, pixelvaultCode: "file_too_large", path: "/v1/audio" },
		});
	});

	it("rejects media kinds it does not host", async () => {
		const fetchMock = vi.fn();
		await expect(
			uploadToPixelVault({
				config,
				bytes: new Uint8Array([1]),
				contentType: "video/mp4",
				filename: "clip.mp4",
				fetch: fetchMock as unknown as typeof fetch,
			}),
		).rejects.toMatchObject({ code: "pixelvault_unsupported_content_type" });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
