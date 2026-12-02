const DAY_MS = 86_400_000;
const SHANGHAI_OFFSET_MS = 8 * 3_600_000;

/** Days since the epoch in UTC+8, so every player shares the same daily boundary. */
export function dayNumber(now: number = Date.now()): number {
	return Math.floor((now + SHANGHAI_OFFSET_MS) / DAY_MS);
}

export function dayLabel(day: number): string {
	return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function msUntilNextDay(now: number = Date.now()): number {
	return (dayNumber(now) + 1) * DAY_MS - SHANGHAI_OFFSET_MS - now;
}

export function clock(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const m = Math.floor(total / 60);
	const s = total % 60;
	return m + ':' + String(s).padStart(2, '0');
}

export function countdown(ms: number): string {
	const total = Math.max(0, Math.ceil(ms / 1000));
	const pad = (n: number) => String(n).padStart(2, '0');
	return pad(Math.floor(total / 3600)) + ':' + pad(Math.floor((total % 3600) / 60)) + ':' + pad(total % 60);
}
