
export const oracleUnit = (key: string): string => {
    if (key.endsWith("Percent")) {
        return "%";
    }

    if (key.endsWith("Ms")) {
        return "ms";
    }

    if (key.endsWith("Bytes")) {
        return "bytes";
    }

    if (key === "uptime" || key === "waitSeconds") {
        return "s";
    }

    if (key === "tps" || key.endsWith("PerSecond")) {
        return "회/s";
    }

    return "개";
};
