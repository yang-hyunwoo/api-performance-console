
import { useState } from "react";

import LiveServerCharts from "./LiveServerCharts";

import type { TargetHistory } from "../../lib/api/target-history";
import type { LiveServerPoint } from "../../types/test-monitoring";

/* ========================================
   Props
======================================== */

type Props = {
    targets: TargetHistory[];
    history: LiveServerPoint[];
    enabled?: boolean;
    durationSeconds: number;
    elapsedSeconds: number;
};

/* ========================================
   Monitoring Utilities
======================================== */

function getCollectionStatus(
    point?: LiveServerPoint
): string {
    if (!point) {
        return "수집 대기";
    }

    if (point.failed) {
        return "최근 수집 실패";
    }

    return "최근 수집 정상";
}

/* ========================================
   Live Target Charts
======================================== */

export default function LiveTargetCharts({
                                             targets,
                                             history,
                                             enabled,
                                             durationSeconds,
                                             elapsedSeconds,
                                         }: Props) {
    /* ========================================
       State
    ======================================== */

    const [selectedTargetId, setSelectedTargetId] = useState("");

    /* ========================================
       Monitoring Validation
    ======================================== */

    if (!enabled) {
        return null;
    }

    // 기존 단일 모니터링 방식 지원
    if (!targets.length) {
        return (
            <LiveServerCharts
                history={history}
                enabled={enabled}
                durationSeconds={durationSeconds}
                elapsedSeconds={elapsedSeconds}
            />
        );
    }

    /* ========================================
       Selected Target
    ======================================== */

    const currentTarget =
        targets.find(
            (target) => target.targetId === selectedTargetId
        ) ?? targets[0];

    const hasSuccessfulCollection = currentTarget.history.some(
        (point) => !point.failed
    );

    const hasDisplayableMetrics = currentTarget.history.some(
        (point) => Object.keys(point.values).length > 0
    );

    const hasNoDisplayableMetrics =
        hasSuccessfulCollection && !hasDisplayableMetrics;

    /* ========================================
       Event Handlers
    ======================================== */

    function handleTargetChange(targetId: string) {
        setSelectedTargetId(targetId);
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <section>
            <h3>
                모니터링 대상 ({targets.length})
            </h3>

            {/* ========================================
                Monitoring Target Status
            ======================================== */}

            <div className="live-charts-grid">
                {targets.map((target) => {
                    const latestPoint = target.history.at(-1);

                    const collectionStatus =
                        getCollectionStatus(latestPoint);

                    return (
                        <div key={target.targetId}>
                            <strong>
                                {target.name}
                            </strong>

                            {" · "}
                            {target.adapter}

                            <p role="status">
                                {collectionStatus}

                                {latestPoint &&
                                    ` · ${latestPoint.time.toFixed(1)}초`}
                            </p>
                        </div>
                    );
                })}
            </div>

            {/* ========================================
                Monitoring Target Selector
            ======================================== */}

            <label>
                차트 대상{" "}

                <select
                    value={currentTarget.targetId}
                    onChange={(event) =>
                        handleTargetChange(event.target.value)
                    }
                >
                    {targets.map((target) => (
                        <option
                            key={target.targetId}
                            value={target.targetId}
                        >
                            {target.name} ({target.targetId})
                        </option>
                    ))}
                </select>
            </label>

            {/* ========================================
                Selected Target Charts
            ======================================== */}

            <LiveServerCharts
                key={currentTarget.targetId}
                history={currentTarget.history}
                enabled
                durationSeconds={durationSeconds}
                elapsedSeconds={elapsedSeconds}
            />

            {/* ========================================
                Empty Metrics State
            ======================================== */}

            {hasNoDisplayableMetrics && (
                <p>
                    표시 가능한 지표 없음
                </p>
            )}
        </section>
    );
}
