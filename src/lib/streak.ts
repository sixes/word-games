import type { Streak } from './types.ts';

export const MAX_FREEZES = 2;

export function newStreak(): Streak {
	return { current: 0, longest: 0, lastDay: null, freezes: MAX_FREEZES };
}

/** Missed days are covered by freezes; a gap larger than the freezes left restarts the streak. */
export function recordPlay(s: Streak, today: number): Streak {
	if (s.lastDay !== null && today <= s.lastDay) return s;
	let { current, freezes } = s;
	const missed = s.lastDay === null ? 0 : today - s.lastDay - 1;
	if (s.lastDay === null || missed > freezes) {
		current = 1;
	} else {
		freezes -= missed;
		current += 1;
	}
	if (current % 7 === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
	return { current, longest: Math.max(s.longest, current), lastDay: today, freezes };
}

export function streakView(s: Streak, today: number) {
	if (s.lastDay === null) return { current: 0, playedToday: false, missed: 0, alive: false };
	const missed = Math.max(0, today - s.lastDay - 1);
	const alive = missed <= s.freezes;
	return {
		current: alive ? s.current : 0,
		playedToday: s.lastDay === today,
		missed: alive ? missed : 0,
		alive
	};
}
