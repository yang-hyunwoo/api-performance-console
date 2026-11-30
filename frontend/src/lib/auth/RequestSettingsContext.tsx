import { createContext, useContext, useCallback, useMemo, useState, type ReactNode } from "react";
import { emptySettings, type RequestSettings } from "./request-settings";

import { useProjectStore } from "../../stores/useProjectStore";
import { readApiProfile, profileSettings } from "./api-profile";

const RequestSettingsContext = createContext<{
    settings: Record<string, RequestSettings>;
    clear: (key: string) => void;
    update: (origin: string, settings: RequestSettings) => void;
} | null>(null);

export function RequestSettingsProvider({
                                            children
                                        }: {
    children: ReactNode
}) {
    const [settings, setSettings] = useState<
        Record<string, RequestSettings>
    >({});

    const clear = useCallback((key: string) => setSettings(previous => { if (!(key in previous)) return previous; const next = {...previous}; delete next[key]; return next; }), []);
    return (
        <RequestSettingsContext.Provider
            value={{
                settings, clear,
                update: (origin, value) =>
                    setSettings(previous => ({
                        ...previous,
                        [origin]: value
                    })),
            }}
        >
            {children}
        </RequestSettingsContext.Provider>
    );
}

export function useRequestSettings(baseUrl: string, projectId?: string, scope = "test", apiKey?: string) {
    const profile = useProjectStore(s => s.projects.find(p => p.id === projectId)?.authProfiles?.find(p => p.id === readApiProfile(apiKey)));
    const context = useContext(RequestSettingsContext);

    if (!context) {
        throw new Error("RequestSettingsProvider가 필요합니다.");
    }

    let origin = "";

    try {
        origin = new URL(baseUrl).origin;
    } catch {
        // 실행 폼에서 유효하지 않은 URL을 검증합니다.
    }

    const key = apiKey ? `api:${apiKey}` : scope === "management" ? `management:${projectId}` : projectId ? `project:${projectId}` : origin;
    const fallback = useMemo(() => profile ? profileSettings(profile) : scope === "management" ? { ...emptySettings, authMode: "none" as const } : emptySettings, [profile, scope]);
    return {
        settings: context.settings[key] ?? fallback,
        clear: context.clear, key,
        update: (value: RequestSettings) => {
            if (origin) {
                context.update(key, value);
            }
        },
    };
}

