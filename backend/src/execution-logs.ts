export type LogStream = "stdout" | "stderr";
export interface ExecutionLogs { stdout: string; stderr: string; truncated: boolean }
const LIMIT = 64 * 1024;
const LINE_LIMIT = 8192;
// Suppress entire potentially sensitive lines rather than attempting to parse arbitrary payloads.
export function sanitizeLogLine(line: string): string {
    line = line.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");
    if (/K6_(?:CREATED_ID|ID_MISSING|ID_EXTRACTION_FAILED)|authorization|cookie|token|password|passwd|secret|api[-_ ]?key|credential|bearer|https?:|[?&][^\s=]+=/i.test(line)) return "[민감 정보 포함 가능 로그 숨김]";
    return line;
}
export class LogCapture {
    private values = {stdout: "", stderr: ""};
    private pending = {stdout: "", stderr: ""};
    private dropping = {stdout: false, stderr: false};
    private truncated = false;
    private append(stream: LogStream, line: string) {
        const value = this.values[stream] + sanitizeLogLine(line) + "\n";
        if (value.length > LIMIT) { this.truncated = true; const start = value.indexOf("\n", value.length - LIMIT); this.values[stream] = value.slice(start + 1); }
        else this.values[stream] = value;
    }
    push(stream: LogStream, chunk: string) {
        const parts = chunk.split("\n");
        for (let i = 0; i < parts.length; i++) {
            if (!this.dropping[stream]) {
                if (this.pending[stream].length + parts[i].length > LINE_LIMIT) { this.pending[stream] = ""; this.dropping[stream] = true; this.truncated = true; }
                else this.pending[stream] += parts[i];
            }
            if (i < parts.length - 1) this.finishLine(stream);
        }
    }
    private finishLine(stream: LogStream) {
        this.append(stream, this.dropping[stream] ? "[긴 로그 생략]" : this.pending[stream].replace(/\r$/, ""));
        this.pending[stream] = ""; this.dropping[stream] = false;
    }
    finish() { for (const stream of ["stdout", "stderr"] as const) if (this.pending[stream] || this.dropping[stream]) this.finishLine(stream); }
    snapshot(): ExecutionLogs { return {...this.values, truncated: this.truncated}; }
}
