import { RUNNER_URL } from "./runner-url";
export async function deleteHistoryRuns(runIds: string[]): Promise<number> {
    const response = await fetch(`${RUNNER_URL}/api/tests/history`, {
        method: "DELETE", headers: {"Content-Type": "application/json"}, body: JSON.stringify({runIds}),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message ?? "이력 삭제 실패");
    return result.deleted;
}
