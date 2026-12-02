// Builds letter-wheel crossword puzzles from the ingested word lists.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DictEntry {
	w: string;
	f: string[];
	lists: Record<string, number>;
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

export interface ListMeta {
	id: string;
	bandSize: number;
}

export const MIN_WORD = 3;
export const MAX_WORD = 7;
export const MIN_ROOT = 5;
export const MAX_GRID_WORDS = 9;
export const MIN_GRID_WORDS = 4;
export const MAX_SPAN = 9;

const PLAYABLE = /^[a-z]+$/;

export function isPlayable(word: string): boolean {
	return PLAYABLE.test(word) && word.length >= MIN_WORD && word.length <= MAX_WORD;
}

export function letterCounts(word: string): Int8Array {
	const counts = new Int8Array(26);
	for (let i = 0; i < word.length; i++) counts[word.charCodeAt(i) - 97]++;
	return counts;
}

export function canForm(word: string, available: Int8Array): boolean {
	const used = new Int8Array(26);
	for (let i = 0; i < word.length; i++) {
		const k = word.charCodeAt(i) - 97;
		if (++used[k] > available[k]) return false;
	}
	return true;
}

export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

interface Cell {
	ch: string;
	across: boolean;
	down: boolean;
}

/** Greedy crossword layout: every word after the first must cross an earlier one. */
export function layout(words: string[]): { placed: Placed[]; left: string[] } {
	const cells = new Map<string, Cell>();
	const key = (r: number, c: number) => r + ',' + c;
	const placed: Placed[] = [];
	let minR = 0;
	let maxR = 0;
	let minC = 0;
	let maxC = 0;

	const put = (word: string, r: number, c: number, d: 0 | 1) => {
		for (let i = 0; i < word.length; i++) {
			const rr = d ? r + i : r;
			const cc = d ? c : c + i;
			const cell = cells.get(key(rr, cc)) ?? { ch: word[i], across: false, down: false };
			if (d) cell.down = true;
			else cell.across = true;
			cells.set(key(rr, cc), cell);
			minR = Math.min(minR, rr);
			maxR = Math.max(maxR, rr);
			minC = Math.min(minC, cc);
			maxC = Math.max(maxC, cc);
		}
		placed.push([word, r, c, d]);
	};

	const fits = (word: string, r: number, c: number, d: 0 | 1): number => {
		const dr = d ? 1 : 0;
		const dc = d ? 0 : 1;
		if (cells.has(key(r - dr, c - dc))) return 0;
		if (cells.has(key(r + dr * word.length, c + dc * word.length))) return 0;
		let crossings = 0;
		for (let i = 0; i < word.length; i++) {
			const rr = r + dr * i;
			const cc = c + dc * i;
			const cell = cells.get(key(rr, cc));
			if (cell) {
				if (cell.ch !== word[i]) return 0;
				if (d ? cell.down : cell.across) return 0;
				crossings++;
			} else if (cells.has(key(rr + dc, cc + dr)) || cells.has(key(rr - dc, cc - dr))) {
				// A new letter beside an existing one would spell an unintended word.
				return 0;
			}
		}
		return crossings;
	};

	const left: string[] = [];
	words.forEach((word, index) => {
		if (index === 0) {
			put(word, 0, 0, 0);
			return;
		}
		let best: { r: number; c: number; d: 0 | 1; score: number } | null = null;
		for (const [k, cell] of cells) {
			const [r0, c0] = k.split(',').map(Number);
			for (let i = 0; i < word.length; i++) {
				if (word[i] !== cell.ch) continue;
				for (const d of [0, 1] as const) {
					const r = d ? r0 - i : r0;
					const c = d ? c0 : c0 - i;
					const crossings = fits(word, r, c, d);
					if (!crossings) continue;
					const endR = d ? r + word.length - 1 : r;
					const endC = d ? c : c + word.length - 1;
					const height = Math.max(maxR, endR) - Math.min(minR, r) + 1;
					const width = Math.max(maxC, endC) - Math.min(minC, c) + 1;
					if (height > MAX_SPAN || width > MAX_SPAN) continue;
					// Compact and roughly square grids read best on a phone.
					const score = crossings * 6 - height * width - Math.abs(height - width) * 2;
					if (!best || score > best.score) best = { r, c, d, score };
				}
			}
		}
		if (best) put(word, best.r, best.c, best.d);
		else left.push(word);
	});

	return {
		placed: placed.map(([w, r, c, d]) => [w, r - minR, c - minC, d] as Placed),
		left
	};
}

export function buildPuzzle(
	root: string,
	listId: string,
	band: number,
	dict: DictEntry[]
): Puzzle | null {
	const available = letterCounts(root);
	const lemmas: DictEntry[] = [];
	const bonus = new Set<string>();
	for (const entry of dict) {
		if (entry.w !== root && isPlayable(entry.w) && canForm(entry.w, available)) lemmas.push(entry);
		for (const form of entry.f) {
			if (isPlayable(form) && canForm(form, available)) bonus.add(form);
		}
	}
	// Words from the target list first, then the most frequent general words; longer words anchor the grid.
	const rankOf = (e: DictEntry) =>
		e.lists[listId] !== undefined ? e.lists[listId] : 100000 + (e.lists.ngsl ?? 50000);
	const chosen = lemmas
		.slice()
		.sort((a, b) => rankOf(a) - rankOf(b))
		.slice(0, MAX_GRID_WORDS + 3)
		.sort((a, b) => b.w.length - a.w.length || rankOf(a) - rankOf(b))
		.map((e) => e.w);

	const { placed } = layout([root, ...chosen]);
	const grid = placed.slice(0, MAX_GRID_WORDS);
	if (grid.length < MIN_GRID_WORDS) return null;
	const inGrid = new Set(grid.map((p) => p[0]));
	for (const entry of lemmas) bonus.add(entry.w);
	for (const word of inGrid) bonus.delete(word);
	return { id: listId + '-' + root, b: band, root, g: grid, x: [...bonus].sort() };
}

export function generateList(list: ListMeta, dict: DictEntry[]) {
	const members = dict
		.filter((e) => e.lists[list.id] !== undefined)
		.sort((a, b) => a.lists[list.id] - b.lists[list.id]);
	const seenLetters = new Set<string>();
	const puzzles: Puzzle[] = [];
	for (const entry of members) {
		if (!isPlayable(entry.w) || entry.w.length < MIN_ROOT) continue;
		const signature = [...entry.w].sort().join('');
		if (seenLetters.has(signature)) continue;
		const band = Math.floor((entry.lists[list.id] - 1) / list.bandSize) + 1;
		const puzzle = buildPuzzle(entry.w, list.id, band, dict);
		if (!puzzle) continue;
		seenLetters.add(signature);
		puzzles.push(puzzle);
	}

	// The daily rotation only uses fuller grids, in a fixed shuffled order.
	const pool = puzzles.map((p, i) => (p.g.length >= 5 ? i : -1)).filter((i) => i >= 0);
	const random = mulberry32(list.id.split('').reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7));
	for (let i = pool.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[pool[i], pool[j]] = [pool[j], pool[i]];
	}

	const playable = members.filter((e) => isPlayable(e.w));
	const covered = new Set<string>();
	for (const p of puzzles) for (const [w] of p.g) covered.add(w);
	const coverage = {
		words: members.length,
		playable: playable.length,
		inGrids: playable.filter((e) => covered.has(e.w)).length,
		puzzles: puzzles.length,
		daily: pool.length
	};
	return { puzzles, daily: pool, coverage };
}

function main() {
	const root = join(dirname(fileURLToPath(import.meta.url)), '..');
	const dict: DictEntry[] = JSON.parse(
		readFileSync(join(root, 'data/build/dictionary.json'), 'utf8')
	);
	const lists: ListMeta[] = JSON.parse(readFileSync(join(root, 'static/data/lists.json'), 'utf8'));
	mkdirSync(join(root, 'static/data'), { recursive: true });
	const report: Record<string, unknown> = {};
	for (const list of lists) {
		const { puzzles, daily, coverage } = generateList(list, dict);
		writeFileSync(
			join(root, `static/data/puzzles-${list.id}.json`),
			JSON.stringify({ puzzles, daily })
		);
		report[list.id] = coverage;
		const pct = ((100 * coverage.inGrids) / coverage.words).toFixed(1);
		console.log(
			`${list.id.padEnd(7)} ${String(coverage.puzzles).padStart(5)} puzzles  daily pool ${String(coverage.daily).padStart(5)}  ` +
				`playable ${coverage.playable}/${coverage.words}  in grids ${coverage.inGrids} (${pct}% of list)`
		);
	}
	writeFileSync(join(root, 'static/data/coverage.json'), JSON.stringify(report, null, 1));
}

if (import.meta.main) main();
