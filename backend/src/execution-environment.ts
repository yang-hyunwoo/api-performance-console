import { childEnvironment } from "./security.js";
import os from 'node:os';
import { execFile } from 'node:child_process';

export interface ExecutionEnvironment {
    capturedAt: string;
    platform: string;
    osRelease: string;
    architecture: string;
    cpuModel: string | null;
    logicalCores: number;
    availableParallelism: number;
    totalMemoryBytes: number;
    freeMemoryBytes: number;
    nodeVersion: string;
    k6Version: string | null;
}

export async function captureExecutionEnvironment(k6Executable: string): Promise<ExecutionEnvironment> {
    const cpus = os.cpus();
    const snapshot: ExecutionEnvironment = {
        capturedAt: new Date().toISOString(), platform: os.platform(), osRelease: os.release(),
        architecture: os.arch(), cpuModel: cpus[0]?.model ?? null, logicalCores: cpus.length,
        availableParallelism: os.availableParallelism(), totalMemoryBytes: os.totalmem(),
        freeMemoryBytes: os.freemem(), nodeVersion: process.version, k6Version: null,
    };
    // Do not persist raw command output, executable paths, hostnames or environment variables.
    snapshot.k6Version = await new Promise<string | null>(resolve => {
        try {
            execFile(k6Executable, ['version'], {timeout: 2000, maxBuffer: 16384, windowsHide: true, env: childEnvironment(process.env)}, (error, stdout) => {
                resolve(error ? null : /\bk6\s+v?(\d+\.\d+\.\d+(?:[-+][\w.+-]+)?)/i.exec(stdout)?.[1] ?? null);
            });
        } catch { resolve(null); }
    });
    return snapshot;
}
