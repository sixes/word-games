<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import WordCard from '#lib/components/WordCard.svelte';
	import { shortGloss } from '#lib/data.ts';
	import { INTERVALS, introduce, markKnown, unmarkKnown } from '#lib/srs.ts';
	import { app, progressOf, saveProgress, t } from '#lib/state.svelte.ts';
	import { dayNumber } from '#lib/time.ts';
	import type { Word } from '#lib/types.ts';

	let { data } = $props();
	const today = dayNumber();
	const first = $derived(data.items[0].word);

	function status(word: Word) {
		const p = app.progress[word.w];
		if (!p || p.state === 'new') return p?.encounters ? t('在游戏里遇到过', 'Met in a puzzle') : t('还没学', 'Not started');
		if (p.state === 'known') return t('已掌握', 'Known');
		const days = p.due === null ? 0 : Math.max(0, p.due - today);
		return t(`学习中 · 第 ${p.box}/${INTERVALS.length} 格 · `, `Learning · box ${p.box}/${INTERVALS.length} · `) +
			(days ? t(`${days} 天后复习`, `review in ${days}d`) : t('今天复习', 'review today'));
	}

	function toggleKnown(word: Word) {
		const p = progressOf(word.w);
		saveProgress([p.markedKnown ? unmarkKnown(p) : markKnown(p, today)]);
	}

	function queue(word: Word) {
		saveProgress([{ ...introduce(progressOf(word.w), today), due: today }]);
	}
</script>

<svelte:head>
	<title>{first.w} {shortGloss(first.zh)} · Wordwave 词浪</title>
	<meta
		name="description"
		content="{first.w}：{first.zh.replace(/\n/g, '；')}。{data.items[0].list.name} 第 {first.r} 位高频词，含音标、例句与中文释义。"
	/>
</svelte:head>

<header class="spread rise">
	<a class="btn" href="/words/"><Icon name="back" size={18} /> {t('词库', 'Words')}</a>
	<div class="row">
		{#if data.prev}<a class="btn nav" href="/word/{data.prev.slug}/" aria-label={data.prev.w}><Icon name="back" size={18} /></a>{/if}
		{#if data.next}<a class="btn nav" href="/word/{data.next.slug}/" aria-label={data.next.w}><Icon name="next" size={18} /></a>{/if}
	</div>
</header>

{#each data.items as item (item.word.w)}
	{@const p = app.progress[item.word.w]}
	<section class="stack rise" style="animation-delay:.05s">
		<WordCard word={item.word} list={item.list} />

		{#if item.word.f.length > 1 || item.also.length}
			<div class="card facts">
				{#if item.word.f.length > 1}
					<div>
						<p class="tiny muted">{t('词形变化', 'Forms')}</p>
						<p class="forms">{item.word.f.join(' · ')}</p>
					</div>
				{/if}
				{#if item.also.length}
					<div>
						<p class="tiny muted">{t('也出现在', 'Also in')}</p>
						<div class="row wrap">
							{#each item.also as other (other.id)}
								<span class="chip">{app.profile.lang === 'zh' ? other.zh : other.name} #{other.rank}</span>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		{/if}

		<div class="card mine">
			<div>
				<p class="tiny muted">{t('我的进度', 'My progress')}</p>
				<p class="state" class:known={p?.state === 'known'}>{status(item.word)}</p>
			</div>
			<div class="stack tight">
				{#if !p || p.introducedAt === null}
					{#if !p?.markedKnown}
						<button class="btn primary block" onclick={() => queue(item.word)}>
							<Icon name="book" size={18} />
							{t('加入今天的学习', "Add to today's session")}
						</button>
					{/if}
				{/if}
				<button class="btn block" onclick={() => toggleKnown(item.word)} data-testid="toggle-known">
					<Icon name={p?.markedKnown ? 'close' : 'check'} size={18} />
					{p?.markedKnown ? t('取消“已掌握”', 'Unmark as known') : t('我已经会了', 'I know this word')}
				</button>
			</div>
		</div>
	</section>
{/each}

<style>
	header {
		margin-bottom: 16px;
	}

	.btn {
		min-height: 42px;
		padding: 0 14px;
		font-size: 0.9rem;
	}

	.btn.block {
		min-height: 48px;
	}

	.nav {
		width: 42px;
		padding: 0;
	}

	section {
		margin-bottom: 22px;
	}

	.facts,
	.mine {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.forms {
		font-weight: 700;
		margin-top: 2px;
	}

	.wrap {
		flex-wrap: wrap;
		margin-top: 6px;
	}

	.state {
		font-weight: 800;
		font-size: 1.05rem;
	}

	.state.known {
		color: var(--good);
	}

	.tight {
		gap: 10px;
	}
</style>
