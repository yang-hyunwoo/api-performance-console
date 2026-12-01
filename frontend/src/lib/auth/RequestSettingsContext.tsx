import { createContext, useContext, useCallback, useMemo, useState, type ReactNode } from "react";
import { emptySettings, type RequestSettings } from "./request-settings";
import { useProjectStore } from "../../stores/useProjectStore";
import { readApiProfile, profileSettings } from "./api-profile";
import { credentialKey, withoutCredentials, withCredentials, type Credentials } from "./credential-memory";
type Entry = { settings: RequestSettings; profileId: string };
const RequestSettingsContext = createContext<{
    entries: Record<string, Entry>;
    credentials: Record<string, Credentials>;
    clear: (key: string) => void;
    update: (key: string, entry: Entry, credentialKey?: string, values?: Credentials) => void;
    clearCredentials: (key: string) => void;
} | null>(null);
export function RequestSettingsProvider({ children }: { children: ReactNode }) {
    const [entries, setEntries] = useState<Record<string, Entry>>({});
    const [credentials, setCredentials] = useState<Record<string, Credentials>>({});
    const clear = useCallback((key: string) => setEntries(previous => { const next = {...previous}; delete next[key]; return next; }), []);
    const clearCredentials = useCallback((key: string) => setCredentials(previous => { const next = {...previous}; delete next[key]; return next; }), []);
    return <RequestSettingsContext.Provider value={{ entries, credentials, clear, clearCredentials,
        update: (key, entry, cacheKey, values) => {
            setEntries(previous => ({...previous, [key]: entry}));
            if (cacheKey && values !== undefined) setCredentials(previous => ({...previous, [cacheKey]: {...values}}));
        }
    }}>{children}</RequestSettingsContext.Provider>;
}
export function useRequestSettings(baseUrl: string, projectId?: string, scope = "test", apiKey?: string) {
    const project = useProjectStore(s => s.projects.find(p => p.id === projectId));
    const context = useContext(RequestSettingsContext);
    if (!context) throw new Error("RequestSettingsProvider가 필요합니다.");
    let origin = "";
    try { origin = new URL(baseUrl).origin; } catch { /* validated on execution */ }
    const baseKey = apiKey ? `api:${apiKey}` : scope === "management" ? `management:${projectId}` : projectId ? `project:${projectId}` : origin;
    const key = scope === "management" ? baseKey : `${baseKey}@${origin}`;
    const entry = context.entries[key];
    const requestedId = entry?.profileId ?? readApiProfile(apiKey);
    const profile = project?.authProfiles?.find(p => p.id === requestedId);
    const profileId = profile?.id ?? "";
    const fallback = useMemo(() => profile ? profileSettings(profile) : scope === "management" ? { ...emptySettings, authMode: "none" as const } : emptySettings, [profile, scope]);
    const raw = entry && (!requestedId || profile) ? entry.settings : fallback;
    const cacheKey = scope !== "management" && projectId && profileId ? credentialKey(projectId, profileId, origin, raw) : undefined;
    const values = cacheKey ? context.credentials[cacheKey] : undefined;
    const settings = useMemo(() => cacheKey ? withCredentials(raw, values ?? {}) : raw, [raw, cacheKey, values]);
    return { settings, profileId, clear: context.clear, key,
        clearLoginCredentials: () => { if (cacheKey) context.clearCredentials(cacheKey); else context.update(key, {profileId, settings: withoutCredentials(raw)}); },
        update: (value: RequestSettings, selectedId = profileId) => {
            if (!origin && scope !== "management") return;
            const linked = project?.authProfiles?.find(p => p.id === selectedId);
            const nextKey = scope !== "management" && projectId && linked ? credentialKey(projectId, linked.id, origin, value) : undefined;
            const login = value.authMode === "auto" ? value.autoLogin : value.sessionLogin;
            context.update(key, {profileId: selectedId, settings: nextKey ? withoutCredentials(value) : value}, nextKey, nextKey ? login.templateValues : undefined);
        }
    };
}
