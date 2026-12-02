export interface ListMeta {
	id: string;
	name: string;
	zh: string;
	blurb: string;
	count: number;
	bandSize: number;
	bands: number;
	source: string;
}

export interface Word {
	w: string;
	r: number;
	b: number;
	zh: string;
	ipa: string;
	f: string[];
	/** [english sentence, mandarin sentence, start of the target word, its length] */
	ex?: [string, string, number, number];
}

/** [word, row, col, direction] where direction 0 is across and 1 is down. */
export type Placed = [string, number, number, 0 | 1];

export interface Puzzle {
	id: string;
	b: number;
	root: string;
	g: Placed[];
	x: string[];
}

export interface PuzzleFile {
	puzzles: Puzzle[];
	daily: number[];
}

export type Mode = 'choice' | 'pick_en' | 'cloze_pick' | 'listen' | 'build' | 'type_zh' | 'cloze' | 'spell_audio';

export interface Progress {
	w: string;
	state: 'new' | 'learning' | 'known';
	box: number;
	/** Day number (UTC+8) the next review is due, or null when nothing is scheduled. */
	due: number | null;
	encounters: number;
	typedCorrect: number;
	markedKnown: boolean;
	introducedAt: number | null;
	knownAt: number | null;
	lastSeen: number | null;
	/** Correct notebook answers still needed before the word leaves the notebook; absent or 0 when it is not in it. */
	drill?: number;
	missed?: number;
}

export interface Streak {
	current: number;
	longest: number;
	lastDay: number | null;
	freezes: number;
}

export interface Result {
	id: string;
	list: string;
	day: number | null;
	ms: number;
	hints: number;
	bonus: number;
	at: number;
}

export interface Placement {
	day: number;
	/** Estimated number of NGSL words the player knows. */
	estimate: number;
	startBand: number;
	tier: number;
	/** Correct answers out of PER_BAND for each band that was tested. */
	scores: number[];
	mastered: boolean;
}

export interface Profile {
	list: string;
	lang: 'zh' | 'en';
	sound: boolean;
	newPerDay: number;
	startBand: Record<string, number>;
	streak: Streak;
	xp: number;
	sparks: number;
	/** Day number of the last solved daily challenge, 0 when none. */
	dailyDay: number;
	onboarded: boolean;
	placement: Placement | null;
	introduced: { day: number; n: number };
}
