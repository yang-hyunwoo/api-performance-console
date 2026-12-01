
import { useState } from "react";

import type { ArchivedRunMonitoring } from "../../lib/server-comparison";

// JVM & Application
import JvmMemoryPanel from "./JvmMemoryPanel";
import JvmGcPanel from "./JvmGcPanel";
import CpuThreadPanel from "./CpuThreadPanel";
import HikariPoolPanel from "./HikariPoolPanel";
import TomcatPanel from "./TomcatPanel";

// Database
import PostgresPanel from "./PostgresPanel";
import MysqlPanel from "./MysqlPanel";
import OraclePanel from "./OraclePanel";
import MssqlPanel from "./MssqlPanel";
import MongoPanel from "./MongoPanel";

// Cache
import RedisPanel from "./RedisPanel";
import MemcachedPanel from "./MemcachedPanel";

// Message Broker
import KafkaPanel from "./KafkaPanel";
import RabbitmqPanel from "./RabbitmqPanel";

// Infrastructure
import LinuxPanel from "./LinuxPanel";
import WindowsPanel from "./WindowsPanel";
import DockerPanel from "./DockerPanel";
import ExtraPanel from "./ExtraPanel";

// Charts & Analysis
import LiveServerCharts from "./LiveServerCharts";
import BottleneckPanel from "./BottleneckPanel";

/* ========================================
   Props
======================================== */

type Props = {
 monitoring: ArchivedRunMonitoring;
 title?: string;
};

/* ========================================
   Constants
======================================== */

const EXTRA_PANEL_KINDS = [
 "kubernetes",
 "nginx",
 "apache",
 "custom",
] as const;

/* ========================================
   Archived Monitoring Panel
======================================== */

export default function ArchivedMonitoringPanel({
                                                 monitoring,
                                                 title = "저장된 서버 모니터링",
                                                }: Props) {
 /* ========================================
    State
 ======================================== */

 const [selectedTargetId, setSelectedTargetId] =
     useState("");

 /* ========================================
    Monitoring Target
 ======================================== */

 const targets = monitoring.targets;

 const selectedTarget =
     targets?.find(
         (target) => target.targetId === selectedTargetId
     ) ?? targets?.[0];

 const monitoringData =
     targets === undefined
         ? monitoring
         : selectedTarget;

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
     <section className="panel">
      <h2>{title}</h2>

      {/* ========================================
                Monitoring Target Summary
            ======================================== */}

      {targets !== undefined && (
          <>
           <p>
            대상 {targets.length}개
            {" · "}
            전체 실패 {monitoring.failures}회
           </p>

           {targets.map((target) => (
               <p key={target.targetId}>
                {target.name} ({target.targetId})
                {" · "}
                수집 {target.attempts}회
                {" / "}
                실패 {target.failures}회
               </p>
           ))}

           {/* 조회 대상 선택 */}
           {selectedTarget && (
               <label>
                조회 대상

                <select
                    value={selectedTarget.targetId}
                    onChange={(event) => {
                     handleTargetChange(
                         event.target.value
                     );
                    }}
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
           )}
          </>
      )}

      {/* ========================================
                Archived Monitoring Data
            ======================================== */}

      {monitoringData ? (
          <>
           {/* 수집 결과 요약 */}
           <p>
            수집 시도 {monitoringData.attempts}회
            {" · "}
            실패 {monitoringData.failures}회
            {" · "}
            설정 주기 {monitoringData.intervalSeconds}초
           </p>

           {/* 표본 보관 제한 안내 */}
           {monitoringData.timelineTruncated && (
               <p>
                최근 3,600개 표본만 보관합니다.
               </p>
           )}

           {/* ========================================
                        JVM & Application Monitoring
                    ======================================== */}

           <JvmMemoryPanel
               monitoring={monitoringData}
           />

           <JvmGcPanel
               gc={monitoringData.gc}
           />

           <CpuThreadPanel
               summary={monitoringData.cpuThreads}
           />

           <HikariPoolPanel
               summary={monitoringData.hikari}
           />

           <TomcatPanel
               summary={monitoringData.tomcat}
           />

           {/* ========================================
                        Database Monitoring
                    ======================================== */}

           <PostgresPanel
               summary={monitoringData.postgres}
           />

           <MysqlPanel
               summary={monitoringData.mysql}
           />

           <OraclePanel
               summary={monitoringData.oracle}
           />

           <MssqlPanel
               summary={monitoringData.mssql}
           />

           <MongoPanel
               summary={monitoringData.mongodb}
           />

           {/* ========================================
                        Redis & Kafka Monitoring
                    ======================================== */}

           <RedisPanel
               summary={monitoringData.redis}
           />

           <KafkaPanel
               summary={monitoringData.kafka}
           />

           {/* ========================================
                        Infrastructure Monitoring
                    ======================================== */}

           <LinuxPanel
               summary={monitoringData.linux}
           />

           <WindowsPanel
               summary={monitoringData.windows}
           />

           <DockerPanel
               summary={monitoringData.docker}
           />

           {/* ========================================
                        Extra Monitoring
                    ======================================== */}

           {EXTRA_PANEL_KINDS.map((kind) => (
               <ExtraPanel
                   key={kind}
                   kind={kind}
                   summary={monitoringData[kind]}
               />
           ))}

           {/* ========================================
                        RabbitMQ & Memcached Monitoring
                    ======================================== */}

           <RabbitmqPanel
               summary={monitoringData.rabbitmq}
           />

           <MemcachedPanel
               summary={monitoringData.memcached}
           />

           {/* ========================================
                        Archived Monitoring Charts
                    ======================================== */}

           <LiveServerCharts
               key={selectedTarget?.targetId ?? "legacy"}
               archived
               enabled
               history={monitoringData.timeline ?? []}
               durationSeconds={0}
               elapsedSeconds={
                   monitoringData.timeline?.at(-1)?.time ?? 0
               }
           />

           {/* ========================================
                        Bottleneck Analysis
                    ======================================== */}

           {selectedTarget && (
               <BottleneckPanel
                   monitoring={monitoringData}
               />
           )}
          </>
      ) : (
          <p>
           저장된 대상이 없습니다.
          </p>
      )}
     </section>
 );
}
