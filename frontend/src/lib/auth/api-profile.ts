import type { AuthProfile } from "../../stores/useProjectStore";
import { emptySettings, type RequestSettings } from "./request-settings";

export function apiProfileKey(projectId?: string, serviceId?: string, method?: string, path?: string, prefix = "") {
    if (!projectId || !serviceId || !method || !path) return undefined;
    const original = prefix && path.startsWith(prefix + "/") ? path.slice(prefix.length) : path;
    return JSON.stringify([projectId, serviceId, method.toUpperCase(), original]);
}
const storageKey = (key: string) => `api-performance:auth-profile:v1:${key}`;
export function readApiProfile(key?: string): string {
    try { return key ? localStorage.getItem(storageKey(key)) ?? "" : ""; } catch { return ""; }
}
export function writeApiProfile(key: string, id: string) {
    if (id) localStorage.setItem(storageKey(key), id);
    else localStorage.removeItem(storageKey(key));
}
export function profileSettings(profile: AuthProfile): RequestSettings {
    return { ...emptySettings, ...profile.settings, autoLogin: { ...profile.settings.autoLogin, body: profile.settings.autoLogin.bodyTemplate ?? "" }, sessionLogin: { ...profile.settings.sessionLogin, body: profile.settings.sessionLogin.bodyTemplate ?? "" } };
}
