<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import Confetti from '#lib/components/Confetti.svelte';
	import Crossword from '#lib/components/Crossword.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import LetterWheel, { type Tile } from '#lib/components/LetterWheel.svelte';
	import WordCard from '#lib/components/WordCard.svelte';
	import { buzz, sfx, speak } from '#lib/audio.ts';
	import { chrome } from '#lib/chrome.svelte.ts';
	import { bandHue, dailyPuzzle, loadIndex, loadLists, loadPuzzles, shortGloss, type Indexed } from '#lib/data.ts';
	import { fx, pulse } from '#lib/fx.ts';
	import { copyText, shareCard, shareText } from '#lib/share.ts';
	import { encounter } from '#lib/srs.ts';
	import { addXp, app, dailyListId, inProgress, init, logReview, markPlayedToday, progressOf, saveProgress, saveResult, t } from '#lib/state.svelte.ts';
	import { streakView } from '#lib/streak.ts';
	import { clock, countdown, dayLabel, dayNumber, msUntilNextDay } from '#lib/time.ts';
	import type { ListMeta, Placed, Puzzle } from '#lib/types.ts';

	type Verdict = 'idle' | 'good' | 'bad' | 'dupe' | 'bonus';

	const today = dayNumber();
	let list = $state<ListMeta | null>(null);
	let index = $state<Map<string, Indexed> | null>(null);
	let puzzle = $state<Puzzle | null>(null);
	let failed = $state('');

	let tiles = $state<Tile[]>([]);
	let found = $state<string[]>([]);
	let bonus = $state<string[]>([]);
	let hinted = $state<string[]>([]);
	let revealed = $state<Record<string, number>>({});
	let hints = $state(0);
	let current = $state('');
	let verdict = $state<Verdict>('idle');
	let shown = $state('');
	let note = $state<{ word: string; text: string } | null>(null);
	let elapsed = $state(0);
	let complete = $state(false);
	let replay = $state(false);
	let earned = $state(0);
	let showBonus = $state(false);
	let toast = $state('');
	let celebrate = $state(0);
	let untilNext = $state(msUntilNextDay());
	let rolledOver = $state(false);

	let startedAt = 0;
	let carried = 0;
	let timer: ReturnType<typeof setInterval> | undefined;
	let verdictTimer: ReturnType<typeof setTimeout> | undefined;
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	const hintedSet = $derived(new Set(hinted));
	const streak = $derived(streakView(app.profile.streak, today));
	const title = $derived(t('每日一题', 'Daily') + ' · ' + dayLabel(today).slice(5));
	const solvedWords = $derived(
		puzzle ? puzzle.g.map((p) => index?.get(p[0])).filter((entry): entry is Indexed => !!entry) : []
	);

	function cellsOf([word, r, c, d]: Placed): string[] {
		return Array.from(word, (_, i) => (d ? r + i : r) + ',' + (d ? c : c + i));
	}

	function shuffled<T>(items: T[]): T[] {
		const copy = items.slice();
		for (let i = copy.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[copy[i], copy[j]] = [copy[j], copy[i]];
		}
		return copy;
	}

	function say(message: string) {
		toast = message;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 1800);
	}

	function flash(kind: Verdict, word: string) {
		verdict = kind;
		shown = word;
		clearTimeout(verdictTimer);
		verdictTimer = setTimeout(() => {
			verdict = 'idle';
			shown = '';
		}, 750);
	}

	function tick() {
		if (!complete && !document.hidden) elapsed = carried + Date.now() - startedAt;
		untilNext = msUntilNextDay();
		rolledOver = dayNumber() !== today;
	}

	function persist() {
		if (!puzzle || complete) return;
		inProgress.save(puzzle.id, { found: [...found], bonus: [...bonus], hinted: [...hinted], ms: elapsed, hints });
	}

	async function start(next: Puzzle) {
		puzzle = next;
		complete = false;
		replay = false;
		showBonus = false;
		note = null;
		earned = 0;
		found = [];
		bonus = [];
		hinted = [];
		revealed = {};
		hints = 0;
		carried = 0;
		elapsed = 0;
		tiles = shuffled(Array.from(next.root, (ch, id) => ({ id, ch })));
		fx.hue = bandHue(next.b);
		document.documentElement.style.setProperty('--hue', String(fx.hue));

		const prior = app.results[next.id];
		if (prior && prior.day === today) {
			// Already solved: show the finished grid without awarding anything twice.
			replay = true;
			complete = true;
			found = next.g.map((p) => p[0]);
			for (const placed of next.g) for (const key of cellsOf(placed)) revealed[key] = 0;
			elapsed = app.results[next.id].ms;
			return;
		}
		const saved = await inProgress.load(next.id);
		if (saved && puzzle === next) {
			found = saved.found.filter((word) => next.g.some((p) => p[0] === word));
			bonus = saved.bonus;
			hinted = saved.hinted;
			hints = saved.hints;
			carried = saved.ms;
			for (const placed of next.g) {
				if (found.includes(placed[0])) for (const key of cellsOf(placed)) revealed[key] = 0;
			}
			for (const key of hinted) revealed[key] = 0;
		}
		startedAt = Date.now();
		elapsed = carried;
	}

	/** Crossing letters can finish a word the player never swiped; count it as found. */
	function sweep() {
		if (!puzzle) return;
		for (const placed of puzzle.g) {
			if (!found.includes(placed[0]) && cellsOf(placed).every((key) => key in revealed)) {
				found.push(placed[0]);
			}
		}
	}

	function reveal(placed: Placed) {
		cellsOf(placed).forEach((key, i) => {
			if (!(key in revealed)) revealed[key] = i * 70;
		});
	}

	function submit(word: string) {
		if (!puzzle || complete) return;
		const placed = puzzle.g.find((p) => p[0] === word);
		if (placed && !found.includes(word)) {
			found.push(word);
			reveal(placed);
			sweep();
			earned += 10;
			addXp(10);
			pulse(1);
			sfx.found(word.length);
			buzz([12, 30, 12]);
			flash('good', word);
			if (app.profile.sound) speak(word);
			const entry = index?.get(word);
			note = { word, text: entry ? shortGloss(entry.word.zh) : '' };
			if (found.length === puzzle.g.length) finish();
			else persist();
		} else if (placed || bonus.includes(word)) {
			sfx.unpick();
			flash('dupe', word);
			say(t('已经找到过了', 'Already found'));
		} else if (puzzle.x.includes(word)) {
			bonus.push(word);
			app.profile.sparks += 1;
			earned += 3;
			addXp(3);
			sfx.bonus();
			pulse(0.5);
			flash('bonus', word);
			say(t('额外单词 +1 火花', 'Bonus word: +1 spark'));
			persist();
		} else {
			sfx.miss();
			buzz(60);
			flash('bad', word);
			if (word.length >= 3) say(t('不在高频词表里', 'Not in the word lists'));
		}
	}

	function hint() {
		if (!puzzle || complete) return;
		if (app.profile.sparks <= 0) {
			say(t('火花用完了，找额外单词可以赚', 'No sparks left. Bonus words earn more'));
			return;
		}
		const target = puzzle.g.find((p) => !found.includes(p[0]));
		const key = target && cellsOf(target).find((k) => !(k in revealed));
		if (!key) return;
		app.profile.sparks -= 1;
		hints += 1;
		revealed[key] = 0;
		hinted.push(key);
		sfx.tap();
		sweep();
		if (found.length === puzzle.g.length) finish();
		else persist();
	}

	function finish() {
		if (!puzzle || !list) return;
		complete = true;
		tick();
		const reward = 50;
		earned += reward;
		addXp(reward);
		app.profile.sparks += 2;
		markPlayedToday();
		app.profile.dailyDay = today;
		saveResult({
			id: puzzle.id,
			list: list.id,
			day: today,
			ms: elapsed,
			hints,
			bonus: bonus.length,
			at: Date.now()
		});
		saveProgress(puzzle.g.map((p) => encounter(progressOf(p[0]), today)));
		for (const p of puzzle.g) logReview({ w: p[0], source: 'puzzle' });
		inProgress.clear(puzzle.id);
		pulse(3);
		setTimeout(() => {
			sfx.win();
			celebrate += 1;
		}, 450);
	}

	function info() {
		return {
			title: 'Wordwave 词浪',
			subtitle: (list?.name ?? '') + ' · ' + dayLabel(today),
			stats: [clock(elapsed), t('提示', 'Hints') + ' ' + hints, t('额外', 'Bonus') + ' ' + bonus.length, t('连续', 'Streak') + ' ' + streak.current],
			puzzle: puzzle!,
			hue: fx.hue
		};
	}

	async function share() {
		const text = shareText(info());
		if (navigator.share) {
			try {
				await navigator.share({ text });
				return;
			} catch (error) {
				if ((error as Error).name === 'AbortError') return;
			}
		}
		say(
			(await copyText(text))
				? t('已复制，可以粘贴分享', 'Copied. Paste it anywhere')
				: t('复制失败，请用“存图”保存分享', 'Could not copy. Use Card to save an image instead')
		);
	}

	async function saveCard() {
		const blob = await shareCard(info());
		if (!blob) return;
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = 'wordwave-' + dayLabel(today) + '.png';
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 2000);
	}

	onMount(() => {
		chrome.immersive = true;
		(async () => {
			await init();
			const lists = await loadLists();
			list = lists.find((item) => item.id === dailyListId(today)) ?? lists[0];
			const file = await loadPuzzles(list.id);
			void loadIndex().then((map) => (index = map));
			await start(dailyPuzzle(file, today));
		})().catch(() => (failed = t('题目加载失败，请刷新重试', 'Could not load the puzzle. Please refresh.')));
		timer = setInterval(tick, 500);
		const leave = () => persist();
		addEventListener('pagehide', leave);
		return () => removeEventListener('pagehide', leave);
	});

	onDestroy(() => {
		clearInterval(timer);
		clearTimeout(verdictTimer);
		clearTimeout(toastTimer);
		if (typeof document === 'undefined') return;
		persist();
		chrome.immersive = false;
		fx.hue = 172;
		document.documentElement.style.removeProperty('--hue');
	});
</script>

<svelte:head>
	<title>{t('开始游戏', 'Play')} · Wordwave 词浪</title>
</svelte:head>

<div class="stage">
	<header class="bar">
		<a class="round" href="/" aria-label={t('返回', 'Back')}><Icon name="back" /></a>
		<div class="title">
			<b>{title}</b>
			<span class="tiny muted">{list ? (app.profile.lang === 'zh' ? list.zh : list.name) : ''}</span>
		</div>
		<span class="chip"><Icon name="clock" size={15} /> {clock(elapsed)}</span>
	</header>

	{#if failed}
		<p class="failed">{failed}</p>
	{:else if puzzle}
		<div class="dots" aria-label={t('进度', 'Progress')}>
			{#each puzzle.g as placed (placed[0])}
				<i class:on={found.includes(placed[0])}></i>
			{/each}
		</div>

		<div class="grid">
			{#key puzzle.id}
				<Crossword {puzzle} {revealed} hinted={hintedSet} />
			{/key}
		</div>

		<div class="note" aria-live="polite">
			{#if toast}
				<span class="toast">{toast}</span>
			{:else if note}
				{#key note.word}
					<span class="gloss"><b>{note.word}</b> {note.text}</span>
				{/key}
			{:else}
				<span class="muted tiny">{t('滑动或点击字母拼单词，电脑上也可以直接打字', 'Swipe or tap the letters. On a keyboard, just type')}</span>
			{/if}
		</div>

		<div class="preview {verdict}" class:live={!!(current || shown)}>
			{#each (shown || current).split('') as ch, i (i)}
				<span>{ch}</span>
			{/each}
		</div>

		<div class="controls">
			<button class="side" onclick={() => (showBonus = !showBonus)} aria-label={t('额外单词', 'Bonus words')}>
				<Icon name="gift" size={22} />
				<b>{bonus.length}<small>/{puzzle.x.length}</small></b>
			</button>
			<LetterWheel {tiles} bind:word={current} disabled={complete} onsubmit={submit} onshuffle={() => (tiles = shuffled(tiles))} />
			<button class="side hint" onclick={hint} disabled={complete} aria-label={t('提示', 'Hint')}>
				<Icon name="bulb" size={22} />
				<b><Icon name="spark" size={12} fill /> {app.profile.sparks}</b>
			</button>
		</div>

		{#if showBonus}
			<div class="sheet card" role="dialog" aria-label={t('额外单词', 'Bonus words')}>
				<div class="spread">
					<b>{t('额外单词', 'Bonus words')} {bonus.length} / {puzzle.x.length}</b>
					<button class="round" onclick={() => (showBonus = false)} aria-label={t('关闭', 'Close')}><Icon name="close" size={18} /></button>
				</div>
				<p class="tiny muted">{t('词表里但不在格子里的词。每找到一个得 1 个火花，可以换提示。', 'List words that are not in the grid. Each one earns a spark you can spend on hints.')}</p>
				<div class="found">
					{#each bonus as word (word)}<span class="chip on">{word}</span>{:else}<span class="muted tiny">{t('还没找到', 'None yet')}</span>{/each}
				</div>
			</div>
		{/if}
	{:else}
		<div class="loading"><span></span><span></span><span></span></div>
	{/if}
</div>

{#if complete && puzzle}
	{#if celebrate}{#key celebrate}<Confetti />{/key}{/if}
	<div class="done" role="dialog" aria-label={t('完成', 'Solved')}>
		<div class="panel">
			<p class="kicker">{replay ? t('已完成', 'Solved earlier') : t('今日挑战完成', 'Daily puzzle solved')}</p>
			<h2 class="grad">{replay ? t('回顾这些词', 'Look back') : t('漂亮！', 'Brilliant!')}</h2>

			<div class="stats">
				<div><Icon name="clock" size={18} /><b>{clock(elapsed)}</b><span>{t('用时', 'Time')}</span></div>
				<div><Icon name="gift" size={18} /><b>{replay ? app.results[puzzle.id]?.bonus ?? 0 : bonus.length}</b><span>{t('额外', 'Bonus')}</span></div>
				{#if !replay}<div><Icon name="star" size={18} /><b>+{earned}</b><span>XP</span></div>{/if}
				<div class="fire"><Icon name="flame" size={18} fill /><b>{streak.current}</b><span>{t('连续天数', 'Day streak')}</span></div>
			</div>

			<p class="tiny muted lead">{t('这一题里的词已加入你的学习队列', 'These words are now queued for learning')}</p>
			<div class="cards">
				{#each solvedWords as entry (entry.word.w)}
					<div class="slide"><WordCard word={entry.word} list={entry.list} compact /></div>
				{/each}
			</div>

			<div class="actions">
				{#if rolledOver}
					<button class="btn primary big block" onclick={() => location.reload()}>
						<Icon name="play" size={18} fill /> {t('新的挑战来了', 'A new challenge is ready')}
					</button>
				{:else}
					<div class="wait" data-testid="next-countdown">
						<span class="tiny muted">{t('每天一题 · 下一题倒计时', 'One challenge a day · next one in')}</span>
						<b class="grad" role="timer">{countdown(untilNext)}</b>
					</div>
				{/if}
				<div class="pair">
					<a class="btn" href="/learn/"><Icon name="book" size={18} /> {t('去学习', 'Learn')}</a>
					<button class="btn" onclick={share} data-testid="share"><Icon name="share" size={18} /> {t('分享', 'Share')}</button>
					<button class="btn" onclick={saveCard}>{t('存图', 'Card')}</button>
				</div>
				<a class="tiny muted home" href="/">{t('回首页', 'Back to home')}</a>
			</div>
		</div>
		{#if toast}<p class="copied" role="status" data-testid="share-status">{toast}</p>{/if}
	</div>
{/if}

<style>
	.stage {
		height: 100dvh;
		max-width: 560px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		padding: max(12px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
		position: relative;
	}

	.bar {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.title {
		flex: 1;
		display: flex;
		flex-direction: column;
		line-height: 1.2;
		min-width: 0;
	}

	.round {
		width: 42px;
		height: 42px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--glass);
		border: 1px solid var(--line);
		flex: none;
	}

	.dots {
		display: flex;
		gap: 5px;
		width: 100%;
	}

	.dots i {
		flex: 1;
		height: 4px;
		border-radius: 4px;
		background: rgba(255, 255, 255, 0.12);
		transition: background 0.4s ease;
	}

	.dots i.on {
		background: linear-gradient(90deg, var(--accent), var(--accent-2));
		box-shadow: 0 0 10px var(--accent);
	}

	.grid {
		flex: 1;
		width: 100%;
		min-height: 120px;
		padding: 6px 0;
	}

	.note {
		min-height: 26px;
		text-align: center;
		max-width: 100%;
	}

	.gloss {
		display: inline-block;
		animation: rise 0.35s ease both;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
		color: var(--mute);
	}

	.gloss b {
		color: var(--accent);
		margin-right: 6px;
	}

	.toast {
		display: inline-block;
		padding: 2px 14px;
		border-radius: 99px;
		background: var(--glass-2);
		font-weight: 700;
		font-size: 0.9rem;
		animation: pop 0.25s ease both;
	}

	.preview {
		height: 46px;
		min-width: 46px;
		padding: 0 14px;
		display: flex;
		align-items: center;
		gap: 3px;
		border-radius: 14px;
		font-size: 1.5rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		opacity: 0;
		transition:
			background 0.15s ease,
			opacity 0.15s ease;
	}

	.preview.live {
		opacity: 1;
		background: rgba(255, 255, 255, 0.1);
	}

	.preview span {
		animation: pop 0.18s ease both;
	}

	.preview.good {
		background: linear-gradient(120deg, var(--accent), var(--accent-2));
		color: #06101c;
		animation: pop 0.3s ease both;
	}

	.preview.bonus {
		background: var(--gold);
		color: #2b1c00;
		animation: pop 0.3s ease both;
	}

	.preview.bad {
		background: rgba(255, 107, 129, 0.25);
		color: var(--bad);
		animation: shake 0.45s ease both;
	}

	.preview.dupe {
		color: var(--mute);
		animation: shake 0.45s ease both;
	}

	.controls {
		width: 100%;
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 6px;
	}

	.side {
		width: 58px;
		padding: 10px 0;
		border-radius: 18px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		background: var(--glass);
		border: 1px solid var(--line);
		color: var(--mute);
		font-size: 0.85rem;
		flex: none;
		transition: transform 0.12s ease;
	}

	.side:active:not(:disabled) {
		transform: scale(0.92);
	}

	.side b {
		display: flex;
		align-items: center;
		gap: 3px;
		color: var(--ink);
	}

	.side small {
		color: var(--dim);
		font-weight: 600;
	}

	.side.hint {
		color: var(--gold);
	}

	.sheet {
		position: absolute;
		left: 16px;
		right: 16px;
		bottom: max(16px, env(safe-area-inset-bottom));
		z-index: 5;
		background: rgba(16, 20, 54, 0.96);
		display: flex;
		flex-direction: column;
		gap: 10px;
		animation: rise 0.25s ease both;
	}

	.found {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.failed {
		margin-top: 30vh;
		color: var(--bad);
	}

	.loading {
		margin-top: 38vh;
		display: flex;
		gap: 8px;
	}

	.loading span {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--accent);
		animation: pop 0.7s ease infinite alternate;
	}

	.loading span:nth-child(2) {
		animation-delay: 0.15s;
	}

	.loading span:nth-child(3) {
		animation-delay: 0.3s;
	}

	.done {
		position: fixed;
		inset: 0;
		z-index: 40;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		background: rgba(4, 6, 20, 0.55);
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
		animation: fade 0.5s ease 0.5s both;
	}

	.panel {
		width: 100%;
		max-width: 560px;
		max-height: 92dvh;
		overflow-y: auto;
		padding: 22px 18px max(20px, env(safe-area-inset-bottom));
		border-radius: 28px 28px 0 0;
		background: linear-gradient(180deg, rgba(24, 30, 76, 0.97), rgba(10, 13, 38, 0.98));
		border: 1px solid var(--line);
		border-bottom: 0;
		text-align: center;
		animation: lift 0.6s cubic-bezier(0.2, 0.9, 0.2, 1) 0.55s both;
	}

	.kicker {
		font-size: 0.85rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--mute);
		font-weight: 700;
	}

	.panel h2 {
		font-size: 2.4rem;
		font-weight: 800;
		line-height: 1.15;
		margin-bottom: 12px;
	}

	.stats {
		display: flex;
		justify-content: center;
		gap: 8px;
		margin-bottom: 14px;
	}

	.stats div {
		flex: 1;
		max-width: 110px;
		padding: 10px 4px;
		border-radius: 16px;
		background: var(--glass);
		border: 1px solid var(--line);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		color: var(--mute);
	}

	.stats b {
		font-size: 1.25rem;
		color: var(--ink);
	}

	.stats span {
		font-size: 0.72rem;
	}

	.stats .fire {
		color: var(--gold);
	}

	.lead {
		margin-bottom: 8px;
	}

	.cards {
		display: flex;
		gap: 10px;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		margin: 0 -18px 16px;
		padding: 0 18px 6px;
		scrollbar-width: none;
	}

	.cards::-webkit-scrollbar {
		display: none;
	}

	.slide {
		flex: 0 0 82%;
		scroll-snap-align: center;
		display: flex;
	}

	.slide :global(.word) {
		width: 100%;
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.wait {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 12px;
		border-radius: 18px;
		background: var(--glass);
		border: 1px solid var(--line);
	}

	.wait b {
		font-size: 2rem;
		font-weight: 800;
		line-height: 1.2;
		font-variant-numeric: tabular-nums;
	}

	.pair {
		display: flex;
		gap: 8px;
	}

	.pair .btn {
		flex: 1;
		padding: 0 10px;
	}

	.home {
		padding: 6px;
	}

	.copied {
		position: fixed;
		top: max(18px, env(safe-area-inset-top));
		left: 50%;
		translate: -50% 0;
		z-index: 41;
		max-width: calc(100vw - 32px);
		padding: 10px 18px;
		border-radius: 999px;
		background: var(--ink);
		color: #06101c;
		font-weight: 700;
		font-size: 0.9rem;
		text-align: center;
		box-shadow: 0 12px 30px -10px #000;
		animation: pop 0.25s ease both;
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}

	@keyframes lift {
		from {
			transform: translateY(100%);
		}
	}
</style>
