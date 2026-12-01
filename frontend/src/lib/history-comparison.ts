export function validMetric(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function compareMetric(before: unknown, after: unknown, higherIsBetter: boolean, comparable: boolean) {
    if (!validMetric(before) || !validMetric(after)) return { delta: null, percent: null, verdict: 'unavailable' as const, beforeWidth: 0, afterWidth: 0 };
    const delta = after - before;
    const relative = before === 0 ? null : delta / before * 100;
    const percent = relative !== null && Number.isFinite(relative) ? relative : null;
    const verdict = !comparable ? 'different' : delta === 0 ? 'same' : (higherIsBetter ? delta > 0 : delta < 0) ? 'improved' : 'worse';
    const max = Math.max(before, after);
    return { delta, percent, verdict, beforeWidth: max ? before / max * 100 : 0, afterWidth: max ? after / max * 100 : 0 };
}
