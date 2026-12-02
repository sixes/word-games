<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Ring from '#lib/components/Ring.svelte';
	import WordCard from '#lib/components/WordCard.svelte';
	import { app, dailyListId, introducedToday, levelInfo, t } from '#lib/state.svelte.ts';
	import { loadLists, loadWords, wordOfDay } from '#lib/data.ts';
	import { fx } from '#lib/fx.ts';
	import { slug } from '#lib/slug.ts';
	import { inNotebook, isDue } from '#lib/srs.ts';
	import { streakView } from '#lib/streak.ts';
	import { countdown, dayLabel, dayNumber, msUntilNextDay } from '#lib/time.ts';
	import type { ListMeta, Word } from '#lib/types.ts';

	let lists = $state<ListMeta[]>([]);
	let words = $state<Word[]>([]);
	let left = $state(msUntilNextDay());
	const today = dayNumber();

	const list = $derived(lists.find((item) => item.id === app.profile.list));
	const streak = $derived(streakView(app.profile.streak, today));
	const level = $derived(levelInfo(app.profile.xp));
	const dailyDone = $derived(app.profile.dailyDay === today);
	const dailySource = $derived(lists.find((item) => item.id === dailyListId(today)));
	const notebook = $derived(words.filter((word) => inNotebook(app.progress[word.w])).length);
	const known = $derived(words.filter((word) => app.progress[word.w]?.state === 'known').length);
	const due = $derived(Object.values(app.progress).filter((p) => isDue(p, today)).length);
	const newLeft = $derived(Math.max(0, app.profile.newPerDay - introducedToday()));
	const featured = $derived(words.length ? wordOfDay(words, today) : null);
	$effect(() => {
		const id = app.profile.list;
		if (!app.ready) return;
		fx.hue = 172;
		void loadWords(id).then((data) => (words = data));
	});

	onMount(() => {
		void loadLists().then((data) => (lists = data));
		const timer = setInterval(() => (left = msUntilNextDay()), 1000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head>
	<title>Wordwave 词浪 · 高频英语单词游戏</title>
	<meta
		name="description"
		content="用最常用的英语高频词玩字母连线填字游戏：NGSL、口语、学术、托业、商务五个词表，每日一题，边玩边记。"
	/>
</svelte:head>

<header class="top spread rise">
	<div class="brand">
		<h1><span class="grad">Wordwave</span> <span class="cn">词浪</span></h1>
		<p class="muted tiny">{t('把最常用的英语单词玩熟', 'Play your way through the words that matter most')}</p>
	</div>
	<a class="streak" class:lit={streak.playedToday} href="/me/" aria-label={t('连续天数', 'Streak')}>
		<Icon name="flame" size={22} fill />
		<b>{streak.current}</b>
	</a>
</header>

<section class="daily card rise" style="animation-delay:.05s">
	<div class="spread">
		<div>
			<p class="tiny muted">{t('每日挑战', 'Daily challenge')} · {dayLabel(today)}</p>
			<h2>{dailySource ? (app.profile.lang === 'zh' ? dailySource.zh : dailySource.name) : ' '}</h2>
		</div>
		{#if dailyDone}
			<span class="chip on"><Icon name="check" size={16} /> {t('已完成', 'Solved')}</span>
		{/if}
	</div>
	{#if dailyDone}
		<div class="wait" data-testid="home-countdown">
			<span class="tiny muted">{t('今天的挑战已完成 · 下一题倒计时', 'Solved for today · next challenge in')}</span>
			<b class="grad" role="timer">{countdown(left)}</b>
		</div>
		<a class="btn block" href="/play/">
			<Icon name="grid" size={18} />
			{t('再看一遍', 'Review it')}
		</a>
	{:else}
		<p class="muted blurb">
			{t('每天只有一题，来自你选的词库。滑动连接字母，拼出所有单词。', 'One challenge a day, drawn from the library you chose. Swipe the letters to find every word.')}
		</p>
		<a class="btn primary big block" href="/play/">
			<Icon name="play" size={20} fill />
			{t('开始今日挑战', "Play today's puzzle")}
		</a>
	{/if}
</section>

<section class="rise" style="animation-delay:.1s">
	<div class="spread head">
		<h2>{t('我的词库', 'My word library')}</h2>
		<span class="tiny muted">{t('每日挑战和学习都用它', 'Used for the daily challenge and for learning')}</span>
	</div>
	<div class="lists" role="radiogroup" aria-label={t('我的词库', 'My word library')}>
		{#each lists as item (item.id)}
			<button
				class="chip"
				class:on={item.id === app.profile.list}
				role="radio"
				aria-checked={item.id === app.profile.list}
				onclick={() => (app.profile.list = item.id)}
				data-testid="library-{item.id}"
			>
				{app.profile.lang === 'zh' ? item.zh : item.name}
			</button>
		{/each}
	</div>
	{#if list}
		<p class="tiny muted pickline">
			{list.count.toLocaleString('en-US')} {t('个高频词', 'high-frequency words')}
			{#if dailyDone && dailySource && dailySource.id !== list.id}
				· {t('明天的挑战会换成这个词库', "Tomorrow's challenge will come from this library")}
			{/if}
		</p>
	{/if}
</section>

<section class="duo rise" style="animation-delay:.15s">
	<a class="card learn" href="/learn/">
		<div class="row">
			<Ring value={list ? known / list.count : 0} size={64} stroke={7}>
				<b>{list ? Math.round((known / list.count) * 100) : 0}%</b>
			</Ring>
			<div>
				<p class="tiny muted">{t('今日学习', "Today's session")}</p>
				<p class="strong">
					{due} {t('个复习', 'reviews')} · {newLeft} {t('个新词', 'new')}
				</p>
				<p class="tiny muted">
					{t('已掌握', 'You know')} {known} / {list?.count ?? 0}{#if notebook}
						· <span class="hard" data-testid="home-notebook">{t('生词本', 'Notebook')} {notebook}</span>{/if}
				</p>
			</div>
		</div>
	</a>
	<a class="card level" href="/me/">
		<p class="tiny muted">{t('等级', 'Level')}</p>
		<p class="lv grad">{level.level}</p>
		<div class="bar"><i style="width:{(level.into / level.need) * 100}%"></i></div>
		<p class="tiny muted">{level.into} / {level.need} XP</p>
	</a>
</section>

{#if featured && list}
	<section class="rise" style="animation-delay:.25s">
		<div class="spread head">
			<h2>{t('每日一词', 'Word of the day')}</h2>
			<a class="tiny muted" href="/word/{slug(featured.w)}/">{t('详情', 'Details')} ›</a>
		</div>
		<WordCard word={featured} {list} compact />
	</section>
{/if}

<style>
	.top {
		margin-bottom: 16px;
	}

	h1 {
		font-size: 1.9rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.1;
	}

	.cn {
		font-size: 1.2rem;
		color: var(--mute);
		font-weight: 700;
	}

	h2 {
		font-size: 1.25rem;
		font-weight: 800;
	}

	.streak {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		border-radius: 999px;
		background: var(--glass);
		border: 1px solid var(--line);
		color: var(--dim);
		font-size: 1.1rem;
	}

	.streak.lit {
		color: var(--gold);
		border-color: rgba(255, 200, 87, 0.5);
		box-shadow: 0 0 24px -6px var(--gold);
	}

	.lists {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding-bottom: 4px;
		margin: 0 -18px;
		padding-inline: 18px;
		scrollbar-width: none;
	}

	.lists::-webkit-scrollbar {
		display: none;
	}

	section {
		margin-bottom: 18px;
	}

	.daily {
		display: flex;
		flex-direction: column;
		gap: 12px;
		position: relative;
		overflow: hidden;
	}

	.daily::before {
		content: '';
		position: absolute;
		inset: -40% -20% auto auto;
		width: 260px;
		height: 260px;
		border-radius: 50%;
		background: radial-gradient(circle, var(--accent-soft), transparent 70%);
		pointer-events: none;
	}

	.blurb {
		font-size: 0.95rem;
	}

	.wait {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		padding: 6px 0;
	}

	.wait b {
		font-size: 2.2rem;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
	}

	.pickline {
		margin-top: 8px;
	}

	.hard {
		color: var(--bad);
		font-weight: 700;
	}

	.duo {
		display: grid;
		grid-template-columns: 1fr 120px;
		gap: 12px;
	}

	.strong {
		font-weight: 800;
	}

	.level {
		display: flex;
		flex-direction: column;
		gap: 4px;
		align-items: flex-start;
	}

	.lv {
		font-size: 2rem;
		font-weight: 800;
		line-height: 1;
	}

	.bar {
		width: 100%;
		height: 6px;
		border-radius: 99px;
		background: rgba(255, 255, 255, 0.1);
		overflow: hidden;
	}

	.bar i {
		display: block;
		height: 100%;
		border-radius: 99px;
		background: linear-gradient(90deg, var(--accent), var(--accent-2));
		transition: width 0.8s ease;
	}

	.head {
		margin-bottom: 10px;
		align-items: baseline;
	}
</style>
