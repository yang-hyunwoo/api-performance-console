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
