import { inNotebook, isDue, modeFor } from './srs.ts';
import type { Mode, Progress, Word } from './types.ts';

export interface Step {
	kind: 'intro' | 'exercise' | 'match';
	word: Word;
	/** The words to pair up in a match round. */
	group?: Word[];
	/** True in notebook practice, where a first-try correct answer counts towards leaving the notebook. */
	drill?: boolean;
	mode: Mode;
	/** True when the answer should move the word between boxes. */
	review: boolean;
	/** False once the word has been asked again after a miss in this session. */
	first: boolean;
}

export interface Plan {
	steps: Step[];
	reviews: number;
	fresh: number;
}

const CHUNK = 5;
export const DRILL_ROUND = 10;

/** Letter tiles only work for plain single words of a comfortable length. */
export function canBuild(word: Word): boolean {
	return /^[a-z]{3,12}$/.test(word.w);
}

function fit(mode: Mode, word: Word): Mode {
	return mode === 'build' && !canBuild(word) ? 'type_zh' : mode;
}

/** Words the player has not been introduced to, puzzle encounters first, then by frequency. */
export function pickNew(
	words: Word[],
	progress: Record<string, Progress>,
	startBand: number,
	count: number
): Word[] {
	if (count <= 0) return [];
	const open = words.filter((word) => {
		const p = progress[word.w];
		return word.zh && (!p || (p.introducedAt === null && !p.markedKnown));
	});
	const met = open.filter((word) => (progress[word.w]?.encounters ?? 0) > 0);
	const rest = open.filter((word) => !(progress[word.w]?.encounters ?? 0) && word.b >= startBand);
	return [...met, ...rest].slice(0, count);
}

export function buildPlan(
	words: Word[],
	progress: Record<string, Progress>,
	today: number,
	startBand: number,
	newCount: number,
	speech: boolean
): Plan {
	const due = words
		.filter((word) => progress[word.w] && isDue(progress[word.w], today))
		.sort((a, b) => progress[a.w].due! - progress[b.w].due! || a.r - b.r);
	const steps: Step[] = due.map((word) => ({
		kind: 'exercise',
		word,
		mode: fit(modeFor(progress[word.w], !!word.ex, speech), word),
		review: true,
		first: true
	}));

	const fresh = pickNew(words, progress, startBand, newCount);
	// Meet a handful, pick their meanings, pair them up, then recall them by typing before the next handful.
	for (let i = 0; i < fresh.length; i += CHUNK) {
		const chunk = fresh.slice(i, i + CHUNK);
		for (const word of chunk) {
			steps.push({ kind: 'intro', word, mode: 'choice', review: false, first: true });
			steps.push({ kind: 'exercise', word, mode: 'choice', review: false, first: true });
		}
		if (chunk.length > 1) steps.push({ kind: 'match', word: chunk[0], group: chunk, mode: 'choice', review: false, first: true });
		for (const word of chunk) {
			steps.push({ kind: 'exercise', word, mode: 'type_zh', review: false, first: true });
		}
	}
	return { steps, reviews: due.length, fresh: fresh.length };
}

/** A round of notebook practice: each missed word once, in a form that changes from round to round. */
export function buildDrill(words: Word[], progress: Record<string, Progress>, speech: boolean): Step[] {
	return words
		.filter((word) => word.zh && inNotebook(progress[word.w]))
		.sort((a, b) => (progress[b.w].missed ?? 0) - (progress[a.w].missed ?? 0) || a.r - b.r)
		.slice(0, DRILL_ROUND)
		.map((word, i) => {
			const forms: Mode[] = ['choice', 'pick_en'];
			if (word.ex) forms.push('cloze_pick');
			if (speech) forms.push('listen');
			if (canBuild(word)) forms.push('build');
			const p = progress[word.w];
			const mode = forms[(i + (p.missed ?? 0) + (p.drill ?? 0)) % forms.length];
			return { kind: 'exercise', word, mode, review: false, first: true, drill: true };
		});
}

export function normalise(answer: string): string {
	return answer.trim().toLowerCase().replace(/[’`]/g, "'");
}

export function isCorrect(step: Step, answer: string): boolean {
	const given = normalise(answer);
	if (!given) return false;
	if (given === step.word.w.toLowerCase()) return true;
	if (step.mode === 'cloze' && step.word.ex) {
		const [sentence, , start, length] = step.word.ex;
		return given === sentence.slice(start, start + length).toLowerCase();
	}
	return false;
}

/** Three wrong meanings from words of similar frequency, shuffled with the right one. */
export function choices(word: Word, words: Word[], random: () => number = Math.random): Word[] {
	const pool = words.filter((other) => other.w !== word.w && other.zh && other.zh !== word.zh);
	const near = pool
		.filter((other) => Math.abs(other.r - word.r) <= 150)
		.sort(() => random() - 0.5)
		.slice(0, 3);
	while (near.length < 3 && pool.length > near.length) {
		const candidate = pool[Math.floor(random() * pool.length)];
		if (!near.includes(candidate)) near.push(candidate);
	}
	const options = [...near, word];
	for (let i = options.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[options[i], options[j]] = [options[j], options[i]];
	}
	return options;
}
