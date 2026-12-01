
/* ========================================
   Constants
======================================== */

const STATUS_METRICS = [
    "up",
    "rdbStatus",
    "aofEnabled",
    "aofStatus",
    "masterLinkUp",
];

/* ========================================
   Redis Metric Units
======================================== */

export const redisUnit = (key: string): string => {
    if (key === "fragmentationRatio") {
        return "ratio";
    }

    if (STATUS_METRICS.includes(key)) {
        return "0/1";
    }

    if (key.endsWith("Percent")) {
        return "%";
    }

    if (key.endsWith("BytesPerSecond")) {
        return "bytes/s";
    }

    if (key.endsWith("Bytes")) {
        return "bytes";
    }

    if (key === "uptime" || key.endsWith("Seconds")) {
        return "s";
    }

    if (key.endsWith("PerSecond")) {
        return "회/s";
    }

    return "개";
};
