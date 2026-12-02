<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { bandHue, bandRange, loadLists, loadWords, shortGloss } from '#lib/data.ts';
	import { fx } from '#lib/fx.ts';
	import { slug } from '#lib/slug.ts';
	import { inNotebook } from '#lib/srs.ts';
	import { app, t } from '#lib/state.svelte.ts';
	import type { ListMeta, Word } from '#lib/types.ts';

	const PAGE_SIZE = 60;
	let lists = $state<ListMeta[]>([]);
	let words = $state<Word[]>([]);
	let band = $state(1);
	let query = $state('');
	let filter = $state<'all' | 'new' | 'learning' | 'known' | 'hard'>('all');
	let page = $state(1);
	let top = $state<HTMLElement | null>(null);

	const list = $derived(lists.find((item) => item.id === app.profile.list));
	const stateOf = (word: Word) => app.progress[word.w]?.state ?? 'new';
	const counts = $derived.by(() => {
		const tally = { new: 0, learning: 0, known: 0 };
		for (const word of words) tally[stateOf(word)] += 1;
		return tally;
	});
	const hard = $derived(words.filter((word) => inNotebook(app.progress[word.w])).length);
	const needle = $derived(query.trim().toLowerCase());
	const matches = $derived(
		words.filter((word) => {
			if (filter === 'hard') return inNotebook(app.progress[word.w]) && (!needle || word.w.toLowerCase().includes(needle));
			if (filter !== 'all' && stateOf(word) !== filter) return false;
			if (!needle) return word.b === band;
			return word.w.toLowerCase().includes(needle) || word.f.some((form) => form.toLowerCase() === needle) || word.zh.includes(needle);
		})
	);
	const pages = $derived(Math.max(1, Math.ceil(matches.length / PAGE_SIZE)));
	const current = $derived(Math.min(page, pages));
	const shown = $derived(matches.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE));
	const numbers = $derived.by(() => {
		const keep = new Set([1, pages, current - 1, current, current + 1]);
		const out: number[] = [];
		for (let n = 1; n <= pages; n++) {
			if (!keep.has(n)) continue;
			if (out.length && n - out[out.length - 1] > 1) out.push(0);
			out.push(n);
		}
		return out;
	});

	$effect(() => {
		void [band, filter, needle, app.profile.list];
		page = 1;
	});

	function go(to: number) {
		page = Math.max(1, Math.min(pages, to));
		top?.scrollIntoView({ block: 'start', behavior: 'smooth' });
	}

	$effect(() => {
		const id = app.profile.list;
		if (!app.ready) return;
		band = 1;
		void loadWords(id).then((data) => (words = data));
	});

	onMount(() => {
		fx.hue = 222;
		void loadLists().then((data) => (lists = data));
	});
</script>

<svelte:head>
	<title>{t('词库', 'Word lists')} · Wordwave 词浪</title>
	<meta name="description" content="NGSL、NGSL 口语、NAWL 学术、TSL 托业、BSL 商务五个高频词表，按词频分段浏览，含中文释义、音标和例句。" />
</svelte:head>

<header class="rise">
	<h1>{t('词库', 'Word lists')}</h1>
	<p class="muted tiny">{list ? t(`${list.name} · ${list.count} 个高频词，按词频排序`, list.blurb) : ''}</p>
</header>

<div class="scroll rise" role="tablist" aria-label={t('词表', 'Word list')}>
	{#each lists as item (item.id)}
		<button class="chip" class:on={item.id === app.profile.list} role="tab" aria-selected={item.id === app.profile.list} onclick={() => (app.profile.list = item.id)}>
			{app.profile.lang === 'zh' ? item.zh : item.name}
		</button>
	{/each}
</div>

<section class="meter card rise" style="animation-delay:.05s">
	<div class="bar" aria-hidden="true">
		<i class="known" style="flex:{counts.known}"></i>
		<i class="learning" style="flex:{counts.learning}"></i>
		<i class="new" style="flex:{Math.max(counts.new, 0.001)}"></i>
	</div>
	<div class="legend">
		{#each [['all', t('全部', 'All'), words.length], ['known', t('已掌握', 'Known'), counts.known], ['learning', t('学习中', 'Learning'), counts.learning], ['new', t('未学', 'New'), counts.new], ['hard', t('生词本', 'Notebook'), hard]] as [key, label, count] (key)}
			<button class="chip {key}" class:on={filter === key} onclick={() => (filter = key as typeof filter)}>
				<i class="dot {key}"></i>{label} <b>{count}</b>
			</button>
		{/each}
	</div>
</section>

<input
	class="search rise"
	type="search"
	bind:value={query}
	placeholder={t('搜索单词或中文', 'Search a word or meaning')}
	aria-label={t('搜索', 'Search')}
	autocomplete="off"
	autocapitalize="off"
	spellcheck="false"
/>

{#if list && !needle && filter !== 'hard'}
	<div class="scroll">
		{#each Array.from({ length: list.bands }, (_, i) => i + 1) as n (n)}
			<button class="chip" class:on={n === band} style="--hue:{bandHue(n)}" onclick={() => (band = n)}>
				{t('频段', 'Band')} {n} · {bandRange(list, n)}
			</button>
		{/each}
	</div>
{/if}

<ul class="grid" bind:this={top} style="--hue:{needle ? 222 : bandHue(band)}">
	{#each shown as word (word.w)}
		<li>
			<a class="item {stateOf(word)}" href="/word/{slug(word.w)}/">
				<span class="rank">{word.r}</span>
				<span class="w">{word.w}</span>
				<span class="zh">{shortGloss(word.zh)}</span>
			</a>
		</li>
	{/each}
</ul>
{#if words.length && !shown.length}
	<p class="muted empty">{t('没有符合条件的单词', 'No words match')}</p>
{:else if pages > 1}
	<nav class="pager" aria-label={t('翻页', 'Pages')}>
		<button class="step" disabled={current === 1} onclick={() => go(current - 1)} aria-label={t('上一页', 'Previous page')} data-testid="page-prev">
			<Icon name="back" size={18} />
		</button>
		{#each numbers as n, i (n || 'gap' + i)}
			{#if n}
				<button class="step" class:on={n === current} aria-current={n === current ? 'page' : undefined} onclick={() => go(n)}>{n}</button>
			{:else}
				<span class="gap">…</span>
			{/if}
		{/each}
		<button class="step" disabled={current === pages} onclick={() => go(current + 1)} aria-label={t('下一页', 'Next page')} data-testid="page-next">
			<Icon name="next" size={18} />
		</button>
	</nav>
	<p class="muted tiny range" data-testid="page-range">
		{(current - 1) * PAGE_SIZE + 1}–{Math.min(matches.length, current * PAGE_SIZE)} / {matches.length}
	</p>
{/if}

<style>
	header {
		margin-bottom: 14px;
	}

	h1 {
		font-size: 1.9rem;
		font-weight: 800;
	}

	.scroll {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding: 2px 18px 12px;
		margin: 0 -18px;
		scrollbar-width: none;
	}

	.scroll::-webkit-scrollbar {
		display: none;
	}

	.meter {
		margin-bottom: 14px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.bar {
		display: flex;
		height: 10px;
		border-radius: 999px;
		overflow: hidden;
		background: rgba(255, 255, 255, 0.08);
	}

	.bar i {
		transition: flex 0.6s ease;
	}

	.known {
		--tone: var(--good);
	}

	.learning {
		--tone: var(--gold);
	}

	.hard {
		--tone: var(--bad);
	}

	.new {
		--tone: rgba(255, 255, 255, 0.22);
	}

	.all {
		--tone: var(--accent);
	}

	.bar i,
	.dot {
		background: var(--tone);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
	}

	.search {
		width: 100%;
		height: 50px;
		padding: 0 18px;
		margin-bottom: 12px;
		border-radius: 999px;
		border: 1px solid var(--line);
		background: rgba(0, 0, 0, 0.28);
		color: var(--ink);
		font: inherit;
		outline: none;
	}

	.search:focus {
		border-color: var(--accent);
		box-shadow: 0 0 0 4px var(--accent-soft);
	}

	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 8px;
	}

	.item {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 2px 8px;
		padding: 10px 12px;
		border-radius: 14px;
		background: var(--glass);
		border: 1px solid var(--line);
		border-left: 3px solid rgba(255, 255, 255, 0.18);
		transition:
			transform 0.12s ease,
			background 0.2s ease;
		content-visibility: auto;
		contain-intrinsic-size: auto 58px;
	}

	.item:hover {
		background: var(--glass-2);
		transform: translateY(-2px);
	}

	.item.learning {
		border-left-color: var(--gold);
	}

	.item.known {
		border-left-color: var(--good);
	}

	.w {
		font-weight: 800;
		grid-column: 1;
		grid-row: 1;
	}

	.rank {
		grid-column: 2;
		grid-row: 1;
		font-size: 0.72rem;
		color: var(--dim);
		align-self: center;
	}

	.zh {
		grid-column: 1 / -1;
		font-size: 0.8rem;
		color: var(--mute);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.grid {
		scroll-margin-top: 16px;
	}

	.empty {
		text-align: center;
		padding: 24px 0;
	}

	.pager {
		display: flex;
		justify-content: center;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 16px;
	}

	.step {
		min-width: 40px;
		height: 40px;
		padding: 0 10px;
		border-radius: 999px;
		display: grid;
		place-items: center;
		background: var(--glass);
		border: 1px solid var(--line);
		font-weight: 700;
		font-size: 0.9rem;
	}

	.step.on {
		color: #06101c;
		border: 0;
		background: linear-gradient(120deg, var(--accent), var(--accent-2));
	}

	.step:disabled {
		opacity: 0.35;
	}

	.gap {
		color: var(--dim);
	}

	.range {
		text-align: center;
		margin-top: 8px;
	}
</style>
