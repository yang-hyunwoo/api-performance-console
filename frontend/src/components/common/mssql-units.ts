
export const mssqlUnit = (key: string): string => {
    if (key.endsWith("Percent")) {
        return "%";
    }

    if (key.endsWith("Ms")) {
        return "ms";
    }

    if (key.endsWith("Bytes")) {
        return "bytes";
    }

    if (
        key === "uptime" ||
        key === "pageLifeSeconds" ||
        key === "lockWaitSeconds"
    ) {
        return "s";
    }

    if (key === "tps" || key.endsWith("PerSecond")) {
        return "회/s";
    }

    return "개";
};
