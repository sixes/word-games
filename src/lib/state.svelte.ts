import * as db from './db.ts';
import { setSound } from './audio.ts';
import { dayNumber } from './time.ts';
import { newProgress } from './srs.ts';
import { newStreak, recordPlay } from './streak.ts';
import type { Mode, Profile, Progress, Result } from './types.ts';

function defaultProfile(): Profile {
	return {
		list: 'ngsl',
		lang: 'zh',
		sound: true,
		newPerDay: 10,
		startBand: {},
		streak: newStreak(),
		xp: 0,
		sparks: 6,
		dailyDay: 0,
		onboarded: false,
		placement: null,
		introduced: { day: 0, n: 0 }
	};
}

export const app = $state({
	ready: false,
	profile: defaultProfile(),
	progress: {} as Record<string, Progress>,
	results: {} as Record<string, Result>
});

let starting: Promise<void> | null = null;

export function init(): Promise<void> {
	starting ??= (async () => {
		try {
			const [saved, progress, results] = await Promise.all([
				db.get<Profile>('kv', 'profile'),
				db.getAll<Progress>('progress'),
				db.getAll<Result>('results')
			]);
			if (saved) {
				// Players who were already using the app are not sent to the first-visit level test.
				const used = saved.xp > 0 || progress.length > 0 || results.length > 0;
				app.profile = { ...defaultProfile(), ...saved, onboarded: saved.onboarded ?? used };
			}
			app.progress = Object.fromEntries(progress.map((p) => [p.w, p]));
			app.results = Object.fromEntries(results.map((r) => [r.id, r]));
		} catch (error) {
			// Private browsing can block IndexedDB; the session still works, it just is not kept.
			console.warn('Local storage unavailable', error);
		}
		setSound(app.profile.sound);
		app.ready = true;
	})();
	return starting;
}

export function saveProfile() {
	setSound(app.profile.sound);
	void db.put('kv', $state.snapshot(app.profile), 'profile').catch(() => {});
}

export function progressOf(word: string): Progress {
	return app.progress[word] ?? newProgress(word);
}

export function saveProgress(items: Progress[]) {
	for (const item of items) app.progress[item.w] = item;
	void db.putMany('progress', items.map((item) => ({ ...item }))).catch(() => {});
}

export function logReview(entry: {
	w: string;
	source: 'review' | 'puzzle';
	mode?: Mode;
	correct?: boolean;
	ms?: number;
}) {
	void db.put('log', { ...entry, ts: Date.now() }).catch(() => {});
}

export function saveResult(result: Result) {
	app.results[result.id] = result;
	void db.put('results', result).catch(() => {});
}

export function addXp(amount: number) {
	app.profile.xp += amount;
}

export function markPlayedToday() {
	app.profile.streak = recordPlay(app.profile.streak, dayNumber());
}

/** The daily challenge comes from the chosen library; once solved, it stays that day's challenge whatever is chosen later. */
export function dailyListId(today: number): string {
	return Object.values(app.results).find((result) => result.day === today)?.list ?? app.profile.list;
}

export function introducedToday(): number {
	return app.profile.introduced.day === dayNumber() ? app.profile.introduced.n : 0;
}

export function countIntroduced(n: number) {
	app.profile.introduced = { day: dayNumber(), n: introducedToday() + n };
}

/** Each level needs a little more than the one before it. */
export function levelInfo(xp: number) {
	let level = 1;
	let floor = 0;
	let need = 100;
	while (xp >= floor + need) {
		floor += need;
		level += 1;
		need = 100 + (level - 1) * 40;
	}
	return { level, into: xp - floor, need };
}

export function t(zh: string, en: string): string {
	return app.profile.lang === 'zh' ? zh : en;
}

const TIERS: [string, string][] = [
	['入门', 'Starter'],
	['初级', 'Elementary'],
	['中级', 'Intermediate'],
	['中高级', 'Upper intermediate'],
	['高级', 'Advanced']
];

export function tierName(tier: number): string {
	return t(...TIERS[tier]);
}

export async function resetAll() {
	await db.wipe().catch(() => {});
	app.profile = defaultProfile();
	app.progress = {};
	app.results = {};
}

export const inProgress = {
	load: (id: string) =>
		db.get<{ found: string[]; bonus: string[]; hinted: string[]; ms: number; hints: number }>('kv', 'run:' + id).catch(() => undefined),
	save: (id: string, value: unknown) => void db.put('kv', value, 'run:' + id).catch(() => {}),
	clear: (id: string) => void db.del('kv', 'run:' + id).catch(() => {})
};
