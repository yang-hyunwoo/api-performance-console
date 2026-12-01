
export const mysqlUnit = (key: string): string => {
    if (key.endsWith("Percent")) {
        return "%";
    }

    if (key.endsWith("Ms")) {
        return "ms";
    }

    if (key.endsWith("BytesPerSecond")) {
        return "bytes/s";
    }

    if (key === "bytesReceived" || key === "bytesSent") {
        return "bytes";
    }

    if (key === "uptime") {
        return "s";
    }

    if (key === "qps" || key.endsWith("PerSecond")) {
        return "회/s";
    }

    return "개";
};
