import type { RequestSettings } from "./request-settings";
import { renderLoginTemplate } from "./login-template";
export type Credentials = Record<string, string>;
export function credentialKey(projectId: string, profileId: string, origin: string, settings: RequestSettings): string | undefined {
    const login = settings.authMode === "auto" ? settings.autoLogin : settings.authMode === "session" ? settings.sessionLogin : undefined;
    if (!login?.bodyTemplate) return undefined;
    return JSON.stringify([projectId, profileId, settings.authMode, login.baseUrl || origin, login.path, login.bodyTemplate]);
}
export function withoutCredentials(settings: RequestSettings): RequestSettings {
    const strip = <T extends RequestSettings["autoLogin"] | RequestSettings["sessionLogin"]>(login: T): T => login.bodyTemplate ? { ...login, templateValues: undefined, body: login.bodyTemplate } : login;
    return { ...settings, autoLogin: strip(settings.autoLogin), sessionLogin: strip(settings.sessionLogin) };
}
export function withCredentials(settings: RequestSettings, values: Credentials): RequestSettings {
    const mode = settings.authMode === "auto" ? "autoLogin" : settings.authMode === "session" ? "sessionLogin" : undefined;
    if (!mode || !settings[mode].bodyTemplate) return settings;
    try { return { ...settings, [mode]: { ...settings[mode], templateValues: values, body: renderLoginTemplate(settings[mode].bodyTemplate!, values) } }; }
    catch { return settings; }
}
