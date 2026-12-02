import type { Mode, Progress } from './types.ts';

/** Days until the next review for boxes 1 to 6. */
export const INTERVALS = [1, 3, 7, 14, 30, 60];
export const KNOWN_BOX = 5;

export function newProgress(w: string): Progress {
	return {
		w,
		state: 'new',
		box: 0,
		due: null,
		encounters: 0,
		typedCorrect: 0,
		markedKnown: false,
		introducedAt: null,
		knownAt: null,
		lastSeen: null
	};
}

/** Meeting a word in a puzzle queues it for learning but never moves its box. */
export function encounter(p: Progress, today: number): Progress {
	return { ...p, encounters: p.encounters + 1, lastSeen: today };
}

export function introduce(p: Progress, today: number): Progress {
	if (p.introducedAt !== null) return p;
	return { ...p, state: 'learning', box: 1, due: today + INTERVALS[0], introducedAt: today, lastSeen: today };
}

export function meetsKnown(p: Progress): boolean {
	return p.markedKnown || (p.box >= KNOWN_BOX && p.typedCorrect >= 1);
}

export function review(p: Progress, correct: boolean, mode: Mode, today: number): Progress {
	const box = correct ? Math.min(INTERVALS.length, Math.max(1, p.box) + 1) : 1;
	const next: Progress = {
		...p,
		box,
		due: today + INTERVALS[box - 1],
		typedCorrect: p.typedCorrect + (correct && mode === 'type_zh' ? 1 : 0),
		markedKnown: correct ? p.markedKnown : false,
		introducedAt: p.introducedAt ?? today,
		lastSeen: today
	};
	const known = meetsKnown(next);
	next.state = known ? 'known' : 'learning';
	next.knownAt = known ? (p.knownAt ?? today) : null;
	return next;
}

export function markKnown(p: Progress, today: number): Progress {
	return { ...p, state: 'known', markedKnown: true, due: null, knownAt: today, lastSeen: today };
}

export function unmarkKnown(p: Progress): Progress {
	const next: Progress = { ...p, markedKnown: false };
	if (meetsKnown(next)) return next;
	return next.introducedAt === null
		? { ...next, state: 'new', knownAt: null, due: null }
		: { ...next, state: 'learning', knownAt: null, due: next.due ?? next.lastSeen };
}

/** A wrong answer puts the word in the notebook until it has been drilled correctly DRILL_NEED times. */
export const DRILL_NEED = 2;

export function miss(p: Progress, today: number): Progress {
	return { ...p, drill: DRILL_NEED, missed: (p.missed ?? 0) + 1, lastSeen: today };
}

export function drilled(p: Progress): Progress {
	return { ...p, drill: Math.max(0, (p.drill ?? 0) - 1) };
}

export function inNotebook(p: Progress | undefined): boolean {
	return (p?.drill ?? 0) > 0;
}

export function isDue(p: Progress, today: number): boolean {
	return p.introducedAt !== null && !p.markedKnown && p.due !== null && p.due <= today;
}

/** Early boxes use recognition, later ones recall; typing carries the most weight, so it guards the boxes that decide "known". */
export function modeFor(p: Progress, hasExample: boolean, canSpeak: boolean): Mode {
	if (p.typedCorrect === 0 && p.box >= 4) return 'type_zh';
	if (p.box <= 1) return hasExample ? 'cloze_pick' : 'pick_en';
	if (p.box === 2) return 'build';
	if (p.box === 3 && canSpeak) return 'spell_audio';
	if (p.box === 4 && hasExample) return 'cloze';
	return 'type_zh';
}
