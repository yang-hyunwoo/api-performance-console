export function validateLoginTemplate(text: unknown): void {
    if (text === undefined || text === "") return;
    if (typeof text !== "string" || text.length > 8192) throw new Error("로그인 Body 템플릿은 8192자 이하의 JSON이어야 합니다.");
    const root: unknown = JSON.parse(text);
    if (!root || typeof root !== "object" || Array.isArray(root)) throw new Error("로그인 Body 템플릿은 JSON 객체여야 합니다.");
    function visit(value: unknown, depth: number): void {
        if (depth > 20) throw new Error("템플릿 중첩이 너무 깊습니다.");
        if (typeof value === "string" && !/^\$\{[A-Za-z_][A-Za-z0-9_]*\}$/.test(value)) throw new Error("문자열 값은 실제 계정 정보 대신 ${변수명} 형식으로 입력해주세요.");
        if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) {
            if (["__proto__", "constructor", "prototype"].includes(key)) throw new Error("허용되지 않는 템플릿 키입니다.");
            visit(child, depth + 1);
        }
    }
    visit(root, 0);
}

export function loginTemplateFields(text: string): string[] {
    validateLoginTemplate(text);
    const names = new Set<string>();
    function visit(v: unknown) {
        if (typeof v === "string") names.add(v.slice(2, -1));
        else if (v && typeof v === "object") Object.values(v).forEach(visit);
    }
    visit(JSON.parse(text));
    return [...names];
}

export function renderLoginTemplate(text: string, values: Record<string, string>): string {
    validateLoginTemplate(text);
    function visit(v: unknown): unknown {
        if (typeof v === "string") {
            const name = v.slice(2, -1);
            return Object.prototype.hasOwnProperty.call(values, name) && values[name] !== "" ? values[name] : v;
        }
        if (Array.isArray(v)) return v.map(visit);
        if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, child]) => [k, visit(child)]));
        return v;
    }
    return JSON.stringify(visit(JSON.parse(text)), null, 2);
}
