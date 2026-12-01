import { useState } from "react";
import type { ThresholdKey } from "../../components/api/ThresholdSettings";

export function useThresholdSettings() {
    const [thresholdActive, setThresholdActive] = useState<Record<ThresholdKey, boolean>>({avg:false,p99:false,tps:false,dropped:false,p95:true,failure:true,rps:true});
    const [thresholdEnabled, setThresholdEnabled] = useState(false);
    const [thresholdAvg, setThresholdAvg] = useState("");
    const [thresholdP99, setThresholdP99] = useState("");
    const [thresholdP95, setThresholdP95] = useState<number | string>(500);
    const [thresholdFailureRate, setThresholdFailureRate] = useState<number | string>(1);
    const [thresholdTps, setThresholdTps] = useState("");
    const [thresholdDropped, setThresholdDropped] = useState("0");
    const [thresholdRps, setThresholdRps] = useState<number | string>(100);
    return { thresholdActive, setThresholdActive, thresholdEnabled, setThresholdEnabled, thresholdAvg, setThresholdAvg, thresholdP99, setThresholdP99, thresholdP95, setThresholdP95, thresholdFailureRate, setThresholdFailureRate, thresholdTps, setThresholdTps, thresholdDropped, setThresholdDropped, thresholdRps, setThresholdRps };
}
