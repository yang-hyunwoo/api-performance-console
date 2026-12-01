
import "./ExecutionEnvironmentPanel.css";

/* ========================================
   Types
======================================== */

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

/* ========================================
   Props
======================================== */

type Props = {
    environment?: ExecutionEnvironment | null;
};

/* ========================================
   Constants
======================================== */

const BYTES_PER_GIB = 1024 ** 3;
const UNKNOWN_VALUE = "확인 불가";

/* ========================================
   Format Utilities
======================================== */

function formatGiB(bytes: number): string {
    const value = bytes / BYTES_PER_GIB;

    return `${value.toFixed(2)} GiB`;
}

/* ========================================
   Environment Information
======================================== */

function createEnvironmentDetails(
    environment: ExecutionEnvironment
): Record<string, string | number | null> {
    return {
        "수집 시각": new Date(
            environment.capturedAt
        ).toLocaleString("ko-KR"),

        "운영체제":
            `${environment.platform} ${environment.osRelease}`,

        "CPU 아키텍처": environment.architecture,
        "CPU 모델": environment.cpuModel,
        "논리 코어": environment.logicalCores,
        "사용 가능 병렬도": environment.availableParallelism,

        "전체 RAM": formatGiB(
            environment.totalMemoryBytes
        ),

        "가용 RAM (OS 보고값)": formatGiB(
            environment.freeMemoryBytes
        ),

        "Node.js": environment.nodeVersion,
        "k6": environment.k6Version,
    };
}

/* ========================================
   Execution Environment Panel
======================================== */

export default function ExecutionEnvironmentPanel({
                                                      environment,
                                                  }: Props) {
    /* ========================================
       Environment Details
    ======================================== */

    const details = environment
        ? Object.entries(createEnvironmentDetails(environment))
        : [];

    /* ========================================
       Render
    ======================================== */

    return (
        <section className="panel execution-environment">
            <h2>테스트 실행 환경</h2>

            {/* 실행 환경 정보 안내 */}
            <p>
                부하 발생 장비의 실행 준비 시점 정보입니다.
                대상 API 서버의 정보가 아닙니다.
            </p>

            {/* ========================================
                Environment Information
            ======================================== */}

            {!environment ? (
                <p>
                    저장된 환경 정보가 없습니다.
                </p>
            ) : (
                <dl>
                    {details.map(([label, value]) => (
                        <div key={label}>
                            <dt>{label}</dt>

                            <dd>
                                {value ?? UNKNOWN_VALUE}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </section>
    );
}
