import type { AppContext } from "../../types";

export function resolveLocalDevRole(
	c: AppContext,
	role: string | null | undefined,
): string | null {
	const normalized = typeof role === "string" ? role.trim().toLowerCase() : "";
	return normalized || null;
}
