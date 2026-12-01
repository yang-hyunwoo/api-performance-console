export function buildStressStages(vus: number, up: string, hold: string, down: string) {
    return [...[1, 2, 3, 4].flatMap(i => {
        const target = Math.ceil(vus * i / 4);
        return [{ duration: up, target }, { duration: hold, target }];
    }), { duration: down, target: 0 }];
}
export function plannedStressVus(vus: number, up: string, hold: string, down: string, elapsed: number): number {
    let previous = 0;
    for (const stage of buildStressStages(vus, up, hold, down)) {
        const seconds = parseInt(stage.duration, 10) * (stage.duration.endsWith("m") ? 60 : 1);
        if (elapsed < seconds) return previous + (stage.target - previous) * Math.max(0, elapsed) / seconds;
        elapsed -= seconds;
        previous = stage.target;
    }
    return 0;
}
