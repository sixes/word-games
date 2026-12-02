import type { ListMeta, Puzzle, PuzzleFile, Word } from './types.ts';

const cache = new Map<string, Promise<unknown>>();

function load<T>(file: string): Promise<T> {
	let pending = cache.get(file) as Promise<T> | undefined;
	if (!pending) {
		pending = fetch('/data/' + file).then((response) => {
			if (!response.ok) throw new Error('Could not load ' + file);
			return response.json() as Promise<T>;
		});
		pending.catch(() => cache.delete(file));
		cache.set(file, pending);
	}
	return pending;
}

export const loadLists = () => load<ListMeta[]>('lists.json');
export const loadWords = (list: string) => load<Word[]>(`words-${list}.json`);
export const loadPuzzles = (list: string) => load<PuzzleFile>(`puzzles-${list}.json`);

export function dailyPuzzle(file: PuzzleFile, day: number): Puzzle {
	return file.puzzles[file.daily[day % file.daily.length]];
}

export function wordOfDay(words: Word[], day: number): Word {
	return words[(day * 7919) % words.length];
}

export function shortGloss(zh: string): string {
	return zh.split('\n')[0] ?? '';
}

export const BAND_HUES = [172, 196, 222, 262, 318, 28, 48, 140];

export function bandHue(band: number): number {
	return BAND_HUES[(band - 1) % BAND_HUES.length];
}

export function bandRange(list: ListMeta, band: number): string {
	const from = (band - 1) * list.bandSize + 1;
	const to = Math.min(list.count, band * list.bandSize);
	return from + '–' + to;
}

export interface Indexed {
	word: Word;
	list: ListMeta;
}

let index: Promise<Map<string, Indexed>> | null = null;

/** Every word across the five lists; a word found in several lists resolves to the earliest one. */
export function loadIndex(): Promise<Map<string, Indexed>> {
	index ??= (async () => {
		const lists = await loadLists();
		const files = await Promise.all(lists.map((list) => loadWords(list.id)));
		const map = new Map<string, Indexed>();
		lists.forEach((list, i) => {
			for (const word of files[i]) {
				const key = word.w.toLowerCase();
				if (!map.has(key)) map.set(key, { word, list });
			}
		});
		return map;
	})();
	index.catch(() => (index = null));
	return index;
}
