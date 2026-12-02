import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canForm, isPlayable, layout, letterCounts, MAX_SPAN, MAX_WORD, MIN_WORD } from '../scripts/generate.ts';
import { bandScore, PER_BAND, sample, shouldStop, summarise, type Answer } from '../src/lib/placement.ts';
import { buildDrill, buildPlan, canBuild, choices, DRILL_ROUND, isCorrect, pickNew } from '../src/lib/session.ts';
import { slug } from '../src/lib/slug.ts';
import { DRILL_NEED, drilled, encounter, inNotebook, INTERVALS, introduce, isDue, markKnown, miss, modeFor, newProgress, review, unmarkKnown } from '../src/lib/srs.ts';
import { MAX_FREEZES, newStreak, recordPlay, streakView } from '../src/lib/streak.ts';
import { countdown, dayNumber, msUntilNextDay } from '../src/lib/time.ts';
import type { ListMeta, PuzzleFile, Streak, Word } from '../src/lib/types.ts';

const read = <T>(file: string) => JSON.parse(readFileSync('static/data/' + file, 'utf8')) as T;
const lists = read<ListMeta[]>('lists.json');

describe('time', () => {
	it('rolls the day over at midnight in UTC+8', () => {
		const before = Date.UTC(2026, 0, 1, 15, 59, 59);
		expect(dayNumber(before + 1000)).toBe(dayNumber(before) + 1);
		expect(msUntilNextDay(before)).toBe(1000);
		expect(countdown(7 * 3_600_000 + 5 * 60_000 + 900)).toBe('07:05:01');
		expect(countdown(-5)).toBe('00:00:00');
	});
});

describe('spaced repetition', () => {
	it('puzzle encounters never move a word between boxes', () => {
		const p = encounter(encounter(newProgress('wave'), 10), 11);
		expect(p).toMatchObject({ state: 'new', box: 0, due: null, encounters: 2, introducedAt: null });
	});

	it('walks the intervals on correct answers and resets on a miss', () => {
		let p = introduce(newProgress('wave'), 100);
		expect(p).toMatchObject({ box: 1, due: 101, state: 'learning' });
		expect(isDue(p, 100)).toBe(false);
		expect(isDue(p, 101)).toBe(true);
		p = review(p, true, 'cloze', 101);
		expect(p).toMatchObject({ box: 2, due: 101 + INTERVALS[1] });
		p = review(p, false, 'type_zh', 104);
		expect(p).toMatchObject({ box: 1, due: 105 });
	});

	it('needs box 5 and one typed recall before a word is known', () => {
		let p = introduce(newProgress('wave'), 0);
		for (let i = 0; i < 4; i++) p = review(p, true, 'cloze', i);
		expect(p.box).toBe(5);
		expect(p.state).toBe('learning');
		expect(modeFor(p, true, true)).toBe('type_zh');
		p = review(p, true, 'type_zh', 9);
		expect(p).toMatchObject({ state: 'known', box: 6, knownAt: 9 });
		p = review(p, false, 'type_zh', 80);
		expect(p).toMatchObject({ state: 'learning', box: 1, knownAt: null });
	});

	it('varies the exercise form as a word moves up the boxes', () => {
		const at = (box: number, typedCorrect = 1) => ({ ...introduce(newProgress('wave'), 0), box, typedCorrect });
		expect(modeFor(at(1), true, true)).toBe('cloze_pick');
		expect(modeFor(at(1), false, true)).toBe('pick_en');
		expect(modeFor(at(2), true, true)).toBe('build');
		expect(modeFor(at(3), true, true)).toBe('spell_audio');
		expect(modeFor(at(3), true, false)).toBe('type_zh');
		expect(modeFor(at(4), true, true)).toBe('cloze');
	});

	it('keeps a missed word in the notebook until it has been drilled correctly', () => {
		let p = miss(introduce(newProgress('wave'), 3), 4);
		expect(p).toMatchObject({ drill: DRILL_NEED, missed: 1, box: 1 });
		expect(inNotebook(p)).toBe(true);
		p = drilled(p);
		expect(inNotebook(p)).toBe(true);
		p = miss(p, 5);
		expect(p).toMatchObject({ drill: DRILL_NEED, missed: 2 });
		for (let i = 0; i < DRILL_NEED; i++) p = drilled(p);
		expect(inNotebook(p)).toBe(false);
		expect(inNotebook(newProgress('sea'))).toBe(false);
		expect(inNotebook(undefined)).toBe(false);
	});

	it('marking known is reversible and takes the word out of review', () => {
		const learning = introduce(newProgress('wave'), 5);
		const marked = markKnown(learning, 6);
		expect(marked.state).toBe('known');
		expect(isDue(marked, 99)).toBe(false);
		expect(unmarkKnown(marked)).toMatchObject({ state: 'learning', markedKnown: false });
		expect(unmarkKnown(markKnown(newProgress('sea'), 6))).toMatchObject({ state: 'new', due: null });
	});
});

describe('streak', () => {
	it('counts consecutive days and ignores a second play on the same day', () => {
		let s = recordPlay(newStreak(), 10);
		s = recordPlay(s, 10);
		s = recordPlay(s, 11);
		expect(s).toMatchObject({ current: 2, longest: 2, freezes: MAX_FREEZES });
	});

	it('spends freezes on missed days and restarts when they run out', () => {
		let s = recordPlay(recordPlay(newStreak(), 10), 11);
		s = recordPlay(s, 13);
		expect(s).toMatchObject({ current: 3, freezes: MAX_FREEZES - 1 });
		expect(streakView(s, 15)).toMatchObject({ current: 3, alive: true, missed: 1 });
		expect(streakView(s, 16)).toMatchObject({ current: 0, alive: false });
		s = recordPlay(s, 20);
		expect(s).toMatchObject({ current: 1, longest: 3 });
	});

	it('refills one freeze on every seventh day', () => {
		let s: Streak = { current: 6, longest: 6, lastDay: 6, freezes: 0 };
		s = recordPlay(s, 7);
		expect(s).toMatchObject({ current: 7, freezes: 1 });
	});
});

describe('learning session', () => {
	const words = read<Word[]>('words-ngsl.json');

	it('queues puzzle encounters ahead of the frequency order', () => {
		const progress = { ocean: encounter(newProgress('ocean'), 1), the: markKnown(newProgress('the'), 1) };
		const picked = pickNew(words, progress, 1, 3).map((word) => word.w);
		expect(picked[0]).toBe('ocean');
		expect(picked).not.toContain('the');
		expect(pickNew(words, {}, 3, 1)[0].b).toBe(3);
	});

	it('plans reviews first, then new words in chunks of intro, choice, matching and typing', () => {
		const due = words[40];
		const progress = { [due.w]: introduce(newProgress(due.w), 9) };
		const plan = buildPlan(words, progress, 10, 1, 6, false);
		expect(plan).toMatchObject({ reviews: 1, fresh: 6 });
		// The first five words get a match round; a single leftover word has nothing to pair with.
		expect(plan.steps).toHaveLength(1 + 6 * 3 + 1);
		expect(plan.steps[0]).toMatchObject({ review: true, kind: 'exercise' });
		expect(plan.steps.slice(1, 11).map((s) => s.kind + ':' + s.mode)).toEqual(
			Array.from({ length: 5 }, () => ['intro:choice', 'exercise:choice']).flat()
		);
		expect(plan.steps[11]).toMatchObject({ kind: 'match' });
		expect(plan.steps[11].group).toHaveLength(5);
		expect(plan.steps.slice(12, 17).every((s) => s.kind === 'exercise' && s.mode === 'type_zh')).toBe(true);
		expect(plan.steps.filter((s) => s.kind === 'match')).toHaveLength(1);
		expect(buildPlan(words, {}, 10, 1, 0, false).steps).toHaveLength(0);
	});

	it('builds notebook practice from missed words only, in mixed forms', () => {
		const progress = Object.fromEntries(
			words.slice(100, 100 + DRILL_ROUND + 4).map((word) => [word.w, miss(introduce(newProgress(word.w), 1), 2)])
		);
		progress[words[5].w] = introduce(newProgress(words[5].w), 1);
		const steps = buildDrill(words, progress, true);
		expect(steps).toHaveLength(DRILL_ROUND);
		expect(steps.every((s) => s.drill && !s.review && inNotebook(progress[s.word.w]))).toBe(true);
		expect(new Set(steps.map((s) => s.mode)).size).toBeGreaterThanOrEqual(4);
		expect(steps.every((s) => s.mode !== 'build' || canBuild(s.word))).toBe(true);
		expect(steps.every((s) => s.mode !== 'cloze_pick' || !!s.word.ex)).toBe(true);
		expect(buildDrill(words, progress, false).some((s) => s.mode === 'listen')).toBe(false);
		expect(buildDrill(words, {}, true)).toHaveLength(0);
		expect(canBuild({ ...words[0], w: 'ice cream' })).toBe(false);
	});

	it('accepts the lemma or the form used in the sentence, ignoring case and spaces', () => {
		const word = words.find((w) => w.ex && w.ex[0].slice(w.ex[2], w.ex[2] + w.ex[3]).toLowerCase() !== w.w)!;
		const surface = word.ex![0].slice(word.ex![2], word.ex![2] + word.ex![3]);
		const step = { kind: 'exercise', word, mode: 'cloze', review: true, first: true } as const;
		expect(isCorrect(step, '  ' + surface.toUpperCase() + ' ')).toBe(true);
		expect(isCorrect(step, word.w)).toBe(true);
		expect(isCorrect(step, word.w + 'x')).toBe(false);
		expect(isCorrect({ ...step, mode: 'type_zh' }, '')).toBe(false);
	});

	it('offers four distinct meanings including the right one', () => {
		for (const word of [words[0], words[1500], words[words.length - 1]]) {
			const options = choices(word, words);
			expect(options).toHaveLength(4);
			expect(options).toContain(word);
			expect(new Set(options.map((o) => o.zh)).size).toBe(4);
		}
	});
});

describe('level test', () => {
	const core = lists[0];
	const words = read<Word[]>('words-ngsl.json');
	const run = (...rights: number[]) =>
		rights.map((n) => Array.from({ length: PER_BAND }, (_, i): Answer => (i < n ? 'right' : 'unsure')));

	it('samples distinct glossed words from the requested band', () => {
		const picked = sample(words, 3);
		expect(picked).toHaveLength(PER_BAND);
		expect(new Set(picked.map((w) => w.w)).size).toBe(PER_BAND);
		expect(picked.every((w) => w.b === 3 && w.zh)).toBe(true);
	});

	it('discounts wrong guesses but not honest "I don\'t know" answers', () => {
		expect(bandScore(['right', 'right', 'right', 'unsure', 'unsure'])).toBeCloseTo(0.6);
		expect(bandScore(['right', 'right', 'right', 'wrong', 'wrong'])).toBeLessThan(0.6);
		expect(bandScore(['wrong', 'wrong', 'wrong', 'wrong', 'right'])).toBe(0);
		expect(shouldStop(run(2)[0])).toBe(true);
		expect(shouldStop(run(3)[0])).toBe(false);
	});

	it('starts new words at the first band the player did not pass', () => {
		expect(summarise(core, run(1), 9)).toMatchObject({ startBand: 1, tier: 0, estimate: 100, mastered: false, day: 9 });
		expect(summarise(core, run(5, 5, 3, 2), 9)).toMatchObject({ startBand: 3, estimate: 1500, tier: 2, scores: [5, 5, 3, 2] });
		const top = summarise(core, run(5, 5, 5, 5, 5, 5), 9);
		expect(top).toMatchObject({ startBand: core.bands, estimate: 2800, tier: 4, mastered: true });
	});
});

describe('word data', () => {
	it('has five lists whose words carry rank, band and gloss fields', () => {
		expect(lists.map((l) => l.id)).toEqual(['ngsl', 'ngsl_s', 'nawl', 'tsl', 'bsl']);
		for (const list of lists) {
			const words = read<Word[]>(`words-${list.id}.json`);
			expect(words).toHaveLength(list.count);
			words.forEach((word, i) => {
				expect(word.r).toBe(i + 1);
				expect(word.b).toBe(Math.ceil(word.r / list.bandSize));
				if (word.ex) expect(word.ex[0].slice(word.ex[2], word.ex[2] + word.ex[3]).length).toBe(word.ex[3]);
			});
		}
	});

	it('makes URL-safe slugs', () => {
		expect(['I', 'ice cream', "o'clock", 'résumé', 'e-book'].map(slug)).toEqual(['i', 'ice-cream', 'o-clock', 'resume', 'e-book']);
	});
});

describe('puzzles', () => {
	it('lays out crossing words without conflicts', () => {
		const { placed } = layout(['planet', 'plane', 'plant', 'lane', 'pant', 'tape']);
		expect(placed.length).toBeGreaterThanOrEqual(4);
	});

	it.each(lists.map((l) => l.id))('%s puzzles are rooted in the list and use only frequency-list words', (id) => {
		const listWords = new Set(read<Word[]>(`words-${id}.json`).map((w) => w.w));
		const anyList = new Set(lists.flatMap((l) => read<Word[]>(`words-${l.id}.json`).map((w) => w.w)));
		const file = read<PuzzleFile>(`puzzles-${id}.json`);
		expect(file.puzzles.length).toBeGreaterThan(200);
		expect(new Set(file.daily).size).toBe(file.daily.length);
		for (const puzzle of file.puzzles) {
			const wheel = letterCounts(puzzle.root);
			expect(listWords.has(puzzle.root)).toBe(true);
			expect(puzzle.g.some((placed) => placed[0] === puzzle.root)).toBe(true);
			const cells = new Map<string, string>();
			const seen = new Set<string>();
			for (const [word, row, col, dir] of puzzle.g) {
				expect(isPlayable(word) && word.length >= MIN_WORD && word.length <= MAX_WORD).toBe(true);
				expect(canForm(word, wheel)).toBe(true);
				expect(anyList.has(word)).toBe(true);
				expect(seen.has(word)).toBe(false);
				seen.add(word);
				[...word].forEach((letter, i) => {
					const r = row + (dir ? i : 0);
					const c = col + (dir ? 0 : i);
					expect(r >= 0 && c >= 0 && r < MAX_SPAN && c < MAX_SPAN).toBe(true);
					const key = r + ',' + c;
					expect(cells.get(key) ?? letter).toBe(letter);
					cells.set(key, letter);
				});
			}
			for (const bonus of puzzle.x) {
				expect(canForm(bonus, wheel)).toBe(true);
				expect(seen.has(bonus)).toBe(false);
			}
		}
		for (const index of file.daily) expect(file.puzzles[index].g.length).toBeGreaterThanOrEqual(5);
	});
});
