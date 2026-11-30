import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ApiOperation } from "../types/api";

const RUNNER_URL = "http://127.0.0.1:4000";
type ImportMode = "url" | "json";
export interface SavedService { id: string; project: string; name: string; importMode: ImportMode; openApiUrl: string; baseUrl: string; operations: ApiOperation[]; source: string; }
interface OpenApiState {
    services: SavedService[];
    saveService: (project: string, name: string) => void;
    selectService: (id: string) => void;
    removeService: (id: string) => void;
    importMode: ImportMode;
    openApiUrl: string;
    baseUrl: string;
    operations: ApiOperation[];
    source: string | null;
    loading: boolean;
    setImportMode: (mode: ImportMode) => void;
    setOpenApiUrl: (url: string) => void;
    setBaseUrl: (url: string) => void;
    loadOpenApi: (file?: File) => Promise<void>;
}

export const useOpenApiStore = create<OpenApiState>()(persist((set, get) => ({
    services: [],
    saveService: (project, name) => {
        const { services, importMode, openApiUrl, baseUrl, operations, source, loading } = get();
        if (loading || !source || !operations.length || !project.trim() || !name.trim()) throw new Error("프로젝트명, 서비스명 및 API 명세가 필요합니다.");
        const url = new URL(baseUrl);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("Base URL은 HTTP(S) Origin이어야 합니다.");
        const existing = services.find(s => s.project === project.trim() && s.name === name.trim());
        const service = { id: existing?.id ?? crypto.randomUUID(), project: project.trim(), name: name.trim(), importMode, openApiUrl, baseUrl: url.origin, operations, source };
        set({ services: [...services.filter(s => s.id !== service.id), service] });
    },
    selectService: id => {
        if (get().loading) return;
        const service = get().services.find(s => s.id === id);
        if (service) set({ importMode: service.importMode, openApiUrl: service.openApiUrl, baseUrl: service.baseUrl, operations: service.operations, source: service.source });
    },
    removeService: id => set(state => ({ services: state.services.filter(s => s.id !== id) })),
    importMode: "url",
    openApiUrl: "http://localhost:8080/v3/api-docs",
    baseUrl: "http://localhost:8080",
    operations: [],
    source: null,
    loading: false,
    setImportMode: importMode => { if (!get().loading) set({ importMode }); },
    setOpenApiUrl: openApiUrl => { if (!get().loading) set({ openApiUrl }); },
    setBaseUrl: baseUrl => { if (!get().loading) set({ baseUrl }); },
    loadOpenApi: async (file) => {
        if (get().loading) throw new Error("이미 명세를 불러오는 중입니다.");
        const { openApiUrl } = get();
        set({ loading: true });
        try {
            let response: Response;
            if (file) {
                if (file.size > 10 * 1024 * 1024) throw new Error("JSON 파일은 10MB 이하만 지원합니다.");
                const text = (await file.text()).replace(/^\uFEFF/, "");
                response = await fetch(`${RUNNER_URL}/api/openapi/import`, {
                    method: "POST", headers: { "Content-Type": "application/json" }, body: text,
                });
            } else {
                const url = new URL(`${RUNNER_URL}/api/openapi`);
                url.searchParams.set("url", openApiUrl);
                response = await fetch(url);
            }
            const data = await response.json() as { operations?: ApiOperation[]; baseUrl?: string; message?: string };
            if (!response.ok) throw new Error(data.message ?? "명세 조회 실패");
            if (!Array.isArray(data.operations)) throw new Error("API 목록 응답이 올바르지 않습니다.");
            const target = new URL(file ? data.baseUrl ?? "http://localhost:8080" : openApiUrl);
            if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) throw new Error("HTTP(S) 서버 주소를 확인해주세요.");
            set({ operations: data.operations, baseUrl: target.origin,
                source: file ? file.name : openApiUrl, importMode: file ? "json" : "url" });
        } finally {
            set({ loading: false });
        }
    },
}), { name: "k6-openapi-services-v1", partialize: state => ({ services: state.services }) }));
