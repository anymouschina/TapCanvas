import { Hono } from "hono";
import type { Next } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppContext, AppEnv } from "../../types";

type TestAuthFixture = {
	userId: string;
	role: string | null;
};

let currentAuthFixture: TestAuthFixture = {
	userId: "user-mallory",
	role: null,
};

const { getHomepageVideoModerationConfig } = vi.hoisted(() => ({
	getHomepageVideoModerationConfig: vi.fn(async () => ({
		configured: false,
		config: null,
	})),
}));

vi.mock("../../middleware/auth", () => ({
	authMiddleware: async (c: AppContext, next: Next) => {
		c.set("userId", currentAuthFixture.userId);
		c.set("auth", {
			sub: currentAuthFixture.userId,
			role: currentAuthFixture.role,
		});
		await next();
	},
}));

vi.mock("../ranking/ranking-control", async () => {
	const actual = await vi.importActual<typeof import("../ranking/ranking-control")>(
		"../ranking/ranking-control",
	);
	return {
		...actual,
		getHomepageVideoModerationConfig,
		getHomepageVideoRankingConfig: vi.fn(async () => ({ configured: false, config: null })),
		getSkillRankingConfig: vi.fn(async () => ({ configured: false, config: null })),
		listSkillMarketplace: vi.fn(async () => ({ items: [] })),
		saveHomepageVideoModerationConfig: vi.fn(),
		saveHomepageVideoRankingConfig: vi.fn(),
		saveSkillRankingConfig: vi.fn(),
	};
});

vi.mock("../observability/request-logs.repo", () => ({
	listApiRequestLogs: vi.fn(async () => []),
}));

vi.mock("../task/vendor-call-logs.repo", () => ({
	ensureVendorCallLogsSchema: vi.fn(async () => undefined),
}));

vi.mock("../../platform/node/prisma", () => ({
	getPrismaClient: () => ({}),
}));

import { statsRouter } from "./stats.routes";

function createApp(): Hono<AppEnv> {
	const app = new Hono<AppEnv>();
	app.route("/stats", statsRouter);
	return app;
}

const SPOOFED_LOCAL_ORIGINS: ReadonlyArray<{ url: string; host: string }> = [
	{ url: "http://localhost", host: "localhost" },
	{ url: "http://localhost:8788", host: "localhost:8788" },
	{ url: "http://127.0.0.1", host: "127.0.0.1" },
	{ url: "http://0.0.0.0", host: "0.0.0.0" },
	{ url: "http://[::1]", host: "[::1]" },
];

const ADMIN_ROUTES: ReadonlyArray<{
	method: "GET" | "PUT" | "POST";
	path: string;
	body?: Record<string, unknown>;
}> = [
	{ method: "GET", path: "/stats" },
	{ method: "GET", path: "/stats/dau?days=7" },
	{ method: "GET", path: "/stats/vendors?days=7" },
	{ method: "GET", path: "/stats/requests?days=90" },
	{ method: "GET", path: "/stats/rankings/skills" },
	{ method: "PUT", path: "/stats/rankings/skills", body: {} },
	{ method: "GET", path: "/stats/rankings/homepage-videos" },
	{
		method: "PUT",
		path: "/stats/rankings/homepage-videos",
		body: {
			engagementWeight: 1,
			freshnessWeight: 99,
			freshnessHalfLifeDays: 1,
			items: {},
		},
	},
	{ method: "GET", path: "/stats/rankings/homepage-video-moderation" },
	{
		method: "PUT",
		path: "/stats/rankings/homepage-video-moderation",
		body: {
			kind: "homepageVideoModeration",
			version: 1,
			blockedAssetIds: ["changed-by-mallory"],
		},
	},
	{ method: "POST", path: "/stats/prompt-evolution/run", body: {} },
	{ method: "GET", path: "/stats/prompt-evolution/runs" },
	{ method: "GET", path: "/stats/prompt-evolution/runtime" },
	{
		method: "POST",
		path: "/stats/prompt-evolution/publish",
		body: { runId: "run-1", canaryPercent: 10 },
	},
	{ method: "POST", path: "/stats/prompt-evolution/rollback", body: {} },
];

describe("statsRouter admin authorization", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		currentAuthFixture = { userId: "user-mallory", role: null };
	});

	it("rejects non-admin users with 403 across all admin routes even on spoofed loopback Host headers", async () => {
		const app = createApp();
		for (const role of [null, "user"] as const) {
			currentAuthFixture = { userId: "user-mallory", role };
			for (const origin of SPOOFED_LOCAL_ORIGINS) {
				for (const route of ADMIN_ROUTES) {
					const res = await app.request(`${origin.url}${route.path}`, {
						method: route.method,
						headers: {
							host: origin.host,
							...(route.body ? { "content-type": "application/json" } : {}),
						},
						...(route.body ? { body: JSON.stringify(route.body) } : {}),
					});
					expect(
						res.status,
						`expected 403 for role=${String(role)} ${route.method} ${origin.url}${route.path}`,
					).toBe(403);
				}
			}
		}
	});

	it("allows authenticated admin users to access admin stats routes", async () => {
		const app = createApp();
		currentAuthFixture = { userId: "user-admin", role: "admin" };

		const res = await app.request("http://canvas.example.com/stats/rankings/homepage-video-moderation", {
			method: "GET",
			headers: { host: "canvas.example.com" },
		});

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ configured: false, config: null });
		expect(getHomepageVideoModerationConfig).toHaveBeenCalledTimes(1);
	});
});
