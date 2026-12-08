import { AppError } from "../../middleware/error";
import type { WorkerEnv } from "../../types";
import { resolveObjectStorageConfig, type ObjectStorageConfig } from "./rustfs.client";

/**
 * PixelVault (https://pixelvault.dev) is an alternative public media host for deployments
 * that run without object storage. It is selected explicitly with PIXELVAULT_API_KEY and is
 * only used where upstream models must fetch media by public URL (TTS/music output, image
 * reference transport). It never silently replaces a configured object storage provider:
 * configuring both is a hard error.
 */

const DEFAULT_PIXELVAULT_API_BASE_URL = "https://api.pixelvault.dev";
const PIXELVAULT_CDN_HOST = "img.pixelvault.dev";

export type PixelVaultConfig = {
	apiKey: string;
	apiBaseUrl: string;
};

export type PublicMediaTarget =
	| { kind: "object_storage"; config: ObjectStorageConfig }
	| { kind: "pixelvault"; config: PixelVaultConfig };

export type PixelVaultUploadResult = {
	id: string;
	url: string;
};

type PixelVaultEnv = {
	PIXELVAULT_API_KEY?: string;
	PIXELVAULT_API_BASE_URL?: string;
};

function readEnvValue(env: PixelVaultEnv, key: keyof PixelVaultEnv): string | undefined {
	const direct = env[key];
	if (typeof direct === "string" && direct.trim()) return direct.trim();
	const fromProcess = globalThis.process?.env?.[key];
	return typeof fromProcess === "string" && fromProcess.trim() ? fromProcess.trim() : undefined;
}

export function resolvePixelVaultConfig(env: WorkerEnv): PixelVaultConfig | null {
	const apiKey = readEnvValue(env, "PIXELVAULT_API_KEY");
	const rawBase = readEnvValue(env, "PIXELVAULT_API_BASE_URL");
	if (!apiKey) {
		if (rawBase) throw new Error("PIXELVAULT_API_BASE_URL is set but PIXELVAULT_API_KEY is missing");
		return null;
	}
	if (!/^pv_(live|test)_/.test(apiKey)) {
		throw new Error("PIXELVAULT_API_KEY must be a secret key (pv_live_… or pv_test_…)");
	}
	const apiBaseUrl = rawBase ?? DEFAULT_PIXELVAULT_API_BASE_URL;
	let parsed: URL;
	try {
		parsed = new URL(apiBaseUrl);
	} catch {
		throw new Error("PIXELVAULT_API_BASE_URL must be an absolute URL");
	}
	if (parsed.protocol !== "https:") throw new Error("PIXELVAULT_API_BASE_URL must use https");
	return { apiKey, apiBaseUrl: parsed.toString().replace(/\/+$/, "") };
}

/**
 * The single host for media that upstream models fetch by URL. Object storage and PixelVault
 * are mutually exclusive; null means neither is configured and callers must fail explicitly.
 */
export function resolvePublicMediaTarget(env: WorkerEnv): PublicMediaTarget | null {
	const objectStorage = resolveObjectStorageConfig(env);
	const pixelvault = resolvePixelVaultConfig(env);
	if (objectStorage && pixelvault) {
		throw new Error(
			"OBJECT_STORAGE_PROVIDER and PIXELVAULT_API_KEY are both configured; choose exactly one public media host",
		);
	}
	if (objectStorage) return { kind: "object_storage", config: objectStorage };
	if (pixelvault) return { kind: "pixelvault", config: pixelvault };
	return null;
}

export function isPixelVaultCdnUrl(rawUrl: string): boolean {
	try {
		const parsed = new URL(rawUrl);
		return parsed.protocol === "https:" && parsed.hostname === PIXELVAULT_CDN_HOST;
	} catch {
		return false;
	}
}

type PixelVaultErrorBody = { error?: { code?: unknown; message?: unknown } };
type PixelVaultSuccessBody = { data?: { id?: unknown; url?: unknown } };

function buildUploadRequest(input: {
	bytes: Uint8Array<ArrayBuffer>;
	contentType: string;
	filename: string;
}): { path: string; headers: Record<string, string>; body: BodyInit } {
	if (input.contentType.startsWith("audio/")) {
		// fetch derives Content-Length from the byte body; PixelVault requires it on raw uploads.
		return {
			path: "/v1/audio",
			headers: {
				"Content-Type": input.contentType,
				"X-PixelVault-Filename": input.filename,
			},
			body: input.bytes,
		};
	}
	if (input.contentType.startsWith("image/")) {
		const form = new FormData();
		form.append("file", new Blob([input.bytes], { type: input.contentType }), input.filename);
		return { path: "/v1/images", headers: {}, body: form };
	}
	throw new AppError("PixelVault 仅用于托管音频与图片", {
		status: 400,
		code: "pixelvault_unsupported_content_type",
		details: { contentType: input.contentType },
	});
}

/** Uploads bytes as a public, permanent PixelVault asset and returns its CDN URL. */
export async function uploadToPixelVault(input: {
	config: PixelVaultConfig;
	bytes: Uint8Array<ArrayBuffer>;
	contentType: string;
	filename: string;
	fetch?: typeof fetch;
}): Promise<PixelVaultUploadResult> {
	const request = buildUploadRequest(input);
	const fetchImpl = input.fetch ?? fetch;
	const response = await fetchImpl(`${input.config.apiBaseUrl}${request.path}`, {
		method: "POST",
		headers: { Authorization: `Bearer ${input.config.apiKey}`, ...request.headers },
		body: request.body,
		signal: AbortSignal.timeout(60_000),
	});
	const body = (await response.json().catch(() => null)) as (PixelVaultErrorBody & PixelVaultSuccessBody) | null;
	if (!response.ok) {
		const code = typeof body?.error?.code === "string" ? body.error.code : null;
		const message = typeof body?.error?.message === "string" ? body.error.message : null;
		throw new AppError(`PixelVault 上传失败：${message ?? `HTTP ${response.status}`}`, {
			status: 502,
			code: "pixelvault_upload_failed",
			details: { httpStatus: response.status, pixelvaultCode: code, path: request.path },
		});
	}
	const id = body?.data?.id;
	const url = body?.data?.url;
	if (typeof id !== "string" || typeof url !== "string" || !url.startsWith("https://")) {
		throw new AppError("PixelVault 上传响应缺少资产 id 或 https URL", {
			status: 502,
			code: "pixelvault_upload_invalid_response",
			details: { httpStatus: response.status, path: request.path },
		});
	}
	return { id, url };
}
