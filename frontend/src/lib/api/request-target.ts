import type { Project, Service } from "../../stores/useProjectStore";

export type TargetMode = "direct" | "gateway";

export function resolveRequestTarget(
    project: Pick<Project, "gatewayUrl">,
    service: Pick<Service, "baseUrl" | "gatewayPrefix">,
    mode: TargetMode,
    path: string
): { baseUrl: string; path: string } {
    const raw = mode === "gateway" ? project.gatewayUrl : service.baseUrl;
    if (!raw) throw new Error("Gateway URL을 먼저 등록해주세요.");
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash) {
        throw new Error("Base URL은 HTTP(S) Origin이어야 합니다.");
    }
    const prefix = mode === "gateway" ? service.gatewayPrefix ?? "" : "";
    if (!/^(?:\/[A-Za-z0-9_~.-]+)*$/.test(prefix) ||
        prefix.split("/").some(part => part === "." || part === "..")) {
        throw new Error("Gateway Prefix가 올바르지 않습니다.");
    }
    if (!path.startsWith("/") || path.startsWith("//") || /[\\?#\s]/.test(path) || /%(?:2f|5c|3f|23|0[0-9a-f]|1[0-9a-f]|7f)/i.test(path) ||
        path.split("/").some(part => /^(?:\.|%2e){1,2}$/i.test(part))) {
        throw new Error("API 경로가 올바르지 않습니다.");
    }
    return { baseUrl: url.origin, path: prefix + path };
}
