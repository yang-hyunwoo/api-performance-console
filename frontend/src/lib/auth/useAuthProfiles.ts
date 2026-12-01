import { validateLoginTemplate } from "./login-template";
import { readApiProfile, profileSettings } from "./api-profile";
import { useState } from "react";
import { origin as validateOrigin, useProjectStore, type AuthProfile } from "../../stores/useProjectStore";
import { emptySettings, type RequestSettings } from "./request-settings";

export function useAuthProfiles(projectId: string | undefined, settings: RequestSettings, update: (value: RequestSettings, profileId?: string) => void, apiKey?: string, activeProfileId?: string) {
    const project = useProjectStore(s => s.projects.find(p => p.id === projectId));
    const change = useProjectStore(s => s.change);
    const busy = useProjectStore(s => s.busy);
    const [profileName, setProfileName] = useState("");
    const [profileError, setProfileError] = useState("");
    const [selection, setSelection] = useState({ projectId, id: readApiProfile(apiKey) });
    const profileId = activeProfileId ?? (selection.projectId === projectId ? selection.id : "");
    const setProfileId = (id: string) => setSelection({ projectId, id });
    const profile = project?.authProfiles?.find(p => p.id === profileId);
    async function saveProfile() {
        if (!project) return;
        try {
            const name = profileName.trim();
            if (!name || name.length > 120) throw new Error("프로필 이름은 1~120자입니다.");
            const { csrf, authMode, autoLogin, sessionLogin, generateRequestId } = settings;
            const origin = (v?: string) => v?.trim() ? validateOrigin(v.trim()) : undefined;
            validateLoginTemplate(autoLogin.bodyTemplate);
            validateLoginTemplate(sessionLogin.bodyTemplate);
            const auto = { bodyTemplate: autoLogin.bodyTemplate, baseUrl: origin(autoLogin.baseUrl), path: autoLogin.path, tokenPath: autoLogin.tokenPath };
            const session = { bodyTemplate: sessionLogin.bodyTemplate, baseUrl: origin(sessionLogin.baseUrl), csrfBaseUrl: origin(sessionLogin.csrfBaseUrl), path: sessionLogin.path, cookieName: sessionLogin.cookieName, csrfEnabled: sessionLogin.csrfEnabled, csrfPath: sessionLogin.csrfPath, csrfTokenPath: sessionLogin.csrfTokenPath, csrfHeaderName: sessionLogin.csrfHeaderName };
            const next: AuthProfile = { id: profile?.id ?? crypto.randomUUID(), name, settings: { csrf: { ...csrf, baseUrl: origin(csrf.baseUrl), targetOrigins: csrf.targetOrigins?.filter(v => v.trim()).map(v => validateOrigin(v.trim())) }, authMode, autoLogin: auto, sessionLogin: session, generateRequestId } };
            await change(ps => ps.map(p => p.id === project.id ? { ...p, authProfiles: [...(p.authProfiles ?? []).filter(x => x.id !== next.id), next] } : p));
            setProfileId(next.id); setProfileError("");
        } catch (e) { setProfileError(String(e)); }
    }
    function applyProfile(p: AuthProfile) {
        update(profileSettings(p), p.id);
        setProfileId(p.id); setProfileName(p.name); setProfileError("");
    }
    function resetProfile() { update({ ...emptySettings, authMode: "none" }, ""); setProfileId(""); setProfileName(""); setProfileError(""); }
    async function deleteProfile() {
        if (!project || !profile || !window.confirm("인증 프로필을 삭제할까요?")) return;
        try { await change(ps => ps.map(p => p.id === project.id ? { ...p, authProfiles: (p.authProfiles ?? []).filter(x => x.id !== profile.id) } : p)); resetProfile(); } catch(e) { setProfileError(String(e)); }
    }
    return { project, busy, profile, profileName, setProfileName, profileError, setProfileError, setProfileId, saveProfile, applyProfile, deleteProfile, resetProfile };
}
