
export const windowsUnit = (key: string): string => {
    if (key.endsWith("Percent")) {
        return "%";
    }

    if (key.endsWith("BytesPerSecond")) {
        return "bytes/s";
    }

    if (key.endsWith("Bytes")) {
        return "bytes";
    }

    if (key === "uptime") {
        return "s";
    }

    if (key.startsWith("load")) {
        return "ratio";
    }

    return "개";
};
