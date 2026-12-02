import { readFileSync } from 'node:fs';
import { error } from '@sveltejs/kit';
import { slug } from '#lib/slug.ts';
import type { ListMeta, Word } from '#lib/types.ts';

interface Entry {
	word: Word;
	list: ListMeta;
	also: { id: string; name: string; zh: string; rank: number }[];
}

let cached: { bySlug: Map<string, Entry[]>; order: string[] } | null = null;

function index() {
	if (cached) return cached;
	const read = <T>(file: string) => JSON.parse(readFileSync('static/data/' + file, 'utf8')) as T;
	const lists = read<ListMeta[]>('lists.json');
	const byWord = new Map<string, Entry>();
	for (const list of lists) {
		for (const word of read<Word[]>(`words-${list.id}.json`)) {
			const key = word.w.toLowerCase();
			const seen = byWord.get(key);
			if (seen) seen.also.push({ id: list.id, name: list.name, zh: list.zh, rank: word.r });
			else byWord.set(key, { word, list, also: [] });
		}
	}
	const bySlug = new Map<string, Entry[]>();
	for (const entry of byWord.values()) {
		const key = slug(entry.word.w);
		const group = bySlug.get(key);
		if (group) group.push(entry);
		else bySlug.set(key, [entry]);
	}
	cached = { bySlug, order: [...bySlug.keys()] };
	return cached;
}

export function entries() {
	return index().order.map((lemma) => ({ lemma }));
}

export function load({ params }: { params: { lemma: string } }) {
	const { bySlug, order } = index();
	const items = bySlug.get(params.lemma);
	if (!items) error(404, 'Word not found');
	const at = order.indexOf(params.lemma);
	const neighbour = (key: string | undefined) => (key ? { slug: key, w: bySlug.get(key)![0].word.w } : null);
	return { items, prev: neighbour(order[at - 1]), next: neighbour(order[at + 1]) };
}
