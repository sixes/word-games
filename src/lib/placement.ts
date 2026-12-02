import type { ListMeta, Placement, Word } from './types.ts';

export const PER_BAND = 5;
export const PASS = 4;
/** A band with this few correct answers ends the test: rarer bands would only be guesses. */
export const STOP_BELOW = 3;

export type Answer = 'right' | 'wrong' | 'unsure';

export function sample(words: Word[], band: number, count: number = PER_BAND, random: () => number = Math.random): Word[] {
	const pool = words.filter((word) => word.b === band && word.zh);
	for (let i = pool.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[pool[i], pool[j]] = [pool[j], pool[i]];
	}
	return pool.slice(0, count);
}

const rights = (answers: Answer[]) => answers.filter((answer) => answer === 'right').length;

/** Share of a band the player knows; a wrong pick among four options cancels a third of a lucky one. */
export function bandScore(answers: Answer[]): number {
	if (!answers.length) return 0;
	const wrong = answers.filter((answer) => answer === 'wrong').length;
	return Math.max(0, rights(answers) - wrong / 3) / answers.length;
}

export function shouldStop(answers: Answer[]): boolean {
	return rights(answers) < STOP_BELOW;
}

function bandSize(list: ListMeta, band: number): number {
	return Math.min(list.count, band * list.bandSize) - (band - 1) * list.bandSize;
}

export function summarise(list: ListMeta, bands: Answer[][], day: number): Placement {
	const scores = bands.map(rights);
	const raw = bands.reduce((sum, answers, i) => sum + bandScore(answers) * bandSize(list, i + 1), 0);
	const estimate = Math.min(list.count, Math.round(raw / 50) * 50);
	const failed = scores.findIndex((score) => score < PASS);
	const mastered = failed === -1 && bands.length === list.bands;
	const startBand = failed === -1 ? Math.min(list.bands, bands.length + 1) : failed + 1;
	const share = estimate / list.count;
	const tier = share < 0.15 ? 0 : share < 0.4 ? 1 : share < 0.65 ? 2 : share < 0.9 ? 3 : 4;
	return { day, estimate, startBand, tier, scores, mastered };
}
