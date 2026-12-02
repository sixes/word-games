<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Ring from '#lib/components/Ring.svelte';
	import { sfx } from '#lib/audio.ts';
	import { loadLists, loadWords } from '#lib/data.ts';
	import { fx } from '#lib/fx.ts';
	import { app, levelInfo, resetAll, t, tierName } from '#lib/state.svelte.ts';
	import { MAX_FREEZES, streakView } from '#lib/streak.ts';
	import { dayLabel, dayNumber } from '#lib/time.ts';
	import type { ListMeta } from '#lib/types.ts';

	const today = dayNumber();
	let lists = $state<ListMeta[]>([]);
	let members = $state<Record<string, string[]>>({});
	let confirming = $state(false);

	const level = $derived(levelInfo(app.profile.xp));
	const streak = $derived(streakView(app.profile.streak, today));
	const results = $derived(Object.values(app.results));
	const dailies = $derived(results.filter((result) => result.day !== null).length);
	const perList = $derived(
		lists.map((list) => {
			const words = members[list.id] ?? [];
			return {
				list,
				known: words.filter((w) => app.progress[w]?.state === 'known').length,
				learning: words.filter((w) => app.progress[w]?.state === 'learning').length
			};
		})
	);

	onMount(() => {
		fx.hue = 318;
		void loadLists().then(async (data) => {
			lists = data;
			const files = await Promise.all(data.map((list) => loadWords(list.id)));
			members = Object.fromEntries(data.map((list, i) => [list.id, files[i].map((word) => word.w)]));
		});
	});

	async function reset() {
		await resetAll();
		confirming = false;
	}
</script>

<svelte:head>
	<title>{t('我的', 'Me')} · Wordwave 词浪</title>
</svelte:head>

<header class="rise">
	<h1>{t('我的进度', 'My progress')}</h1>
</header>

<section class="hero card rise" style="animation-delay:.05s">
	<Ring value={level.into / level.need} size={112} stroke={10}>
		<div>
			<p class="tiny muted">{t('等级', 'Level')}</p>
			<b class="lv grad">{level.level}</b>
		</div>
	</Ring>
	<div class="stack tight">
		<p><b>{app.profile.xp}</b> XP <span class="tiny muted">· {t('距下一级', 'next level in')} {level.need - level.into}</span></p>
		<p class="row"><span class="flame" class:lit={streak.playedToday}><Icon name="flame" size={20} fill /></span>
			<b>{streak.current}</b> {t('天连续', 'day streak')}
			<span class="tiny muted">· {t('最长', 'best')} {app.profile.streak.longest}</span>
		</p>
		<p class="row" title={t('漏掉一天时自动使用', 'Used automatically when you miss a day')}>
			{#each Array.from({ length: MAX_FREEZES }, (_, i) => i) as i (i)}
				<span class="freeze" class:have={i < app.profile.streak.freezes}><Icon name="snow" size={18} /></span>
			{/each}
			<span class="tiny muted">{t('连续保护', 'streak freezes')}</span>
		</p>
	</div>
</section>

<section class="tiles rise" style="animation-delay:.1s">
	<div class="card tile"><b>{results.length}</b><span class="tiny muted">{t('解开的题', 'puzzles solved')}</span></div>
	<div class="card tile"><b>{dailies}</b><span class="tiny muted">{t('每日一题', 'dailies solved')}</span></div>
	<div class="card tile"><b class="gold">{app.profile.sparks}</b><span class="tiny muted">{t('提示火花', 'hint sparks')}</span></div>
</section>

<section class="card rise" style="animation-delay:.15s">
	<h2>{t('各词表掌握情况', 'Words known by list')}</h2>
	<div class="stack tight">
		{#each perList as item (item.list.id)}
			<div>
				<div class="spread tiny">
					<span>{app.profile.lang === 'zh' ? item.list.zh : item.list.name}</span>
					<span class="muted">{item.known} / {item.list.count}{item.learning ? ` · ${item.learning} ${t('学习中', 'learning')}` : ''}</span>
				</div>
				<div class="bar">
					<i class="k" style="width:{(item.known / item.list.count) * 100}%"></i>
					<i class="l" style="width:{(item.learning / item.list.count) * 100}%"></i>
				</div>
			</div>
		{/each}
	</div>
</section>

<section class="card rise" style="animation-delay:.18s">
	<h2>{t('词汇量水平', 'Vocabulary level')}</h2>
	<div class="spread">
		{#if app.profile.placement}
			<p>
				<b>{tierName(app.profile.placement.tier)}</b>
				<span class="tiny muted block">
					{t('约认识', 'About')} {app.profile.placement.estimate} {t('个核心词 · 测于', 'core words · tested')} {dayLabel(app.profile.placement.day)}
				</span>
			</p>
		{:else}
			<p class="tiny muted">{t('还没测过。两三分钟测出你的起点。', 'Not tested yet. Find your starting point in two or three minutes.')}</p>
		{/if}
		<a class="btn" href="/test/?next=/me/" data-testid="retake">{app.profile.placement ? t('重测', 'Retake') : t('去测试', 'Take the test')}</a>
	</div>
</section>

<section class="card rise" style="animation-delay:.2s">
	<h2>{t('设置', 'Settings')}</h2>
	<div class="setting">
		<span>{t('界面语言', 'Language')}</span>
		<div class="seg">
			<button class:on={app.profile.lang === 'zh'} onclick={() => (app.profile.lang = 'zh')}>中文</button>
			<button class:on={app.profile.lang === 'en'} onclick={() => (app.profile.lang = 'en')}>English</button>
		</div>
	</div>
	<div class="setting">
		<span>{t('音效与朗读', 'Sound and speech')}</span>
		<div class="seg">
			<button class:on={app.profile.sound} onclick={() => { app.profile.sound = true; sfx.tap(); }}>{t('开', 'On')}</button>
			<button class:on={!app.profile.sound} onclick={() => (app.profile.sound = false)}>{t('关', 'Off')}</button>
		</div>
	</div>
	<div class="setting">
		<span>{t('每天新词数', 'New words a day')}</span>
		<div class="seg">
			{#each [5, 10, 15, 20] as n (n)}
				<button class:on={app.profile.newPerDay === n} onclick={() => (app.profile.newPerDay = n)}>{n}</button>
			{/each}
		</div>
	</div>
	<div class="setting">
		<span>
			{t('清除本机进度', 'Erase progress on this device')}
			<span class="tiny muted block">{t('进度只保存在这个浏览器里', 'Progress is stored only in this browser')}</span>
		</span>
		{#if confirming}
			<div class="row">
				<button class="btn danger" onclick={reset} data-testid="reset-confirm">{t('确认清除', 'Erase')}</button>
				<button class="btn" onclick={() => (confirming = false)}>{t('取消', 'Cancel')}</button>
			</div>
		{:else}
			<button class="btn" onclick={() => (confirming = true)} data-testid="reset">{t('清除', 'Erase')}</button>
		{/if}
	</div>
</section>

<a class="about muted tiny" href="/about/">{t('关于、词表来源与授权', 'About, sources and licences')} ›</a>

<style>
	header {
		margin-bottom: 14px;
	}

	h1 {
		font-size: 1.9rem;
		font-weight: 800;
	}

	h2 {
		font-size: 1.05rem;
		font-weight: 800;
		margin-bottom: 12px;
	}

	section {
		margin-bottom: 14px;
	}

	.hero {
		display: flex;
		align-items: center;
		gap: 18px;
	}

	.lv {
		font-size: 2.2rem;
		font-weight: 800;
		display: block;
	}

	.tight {
		gap: 10px;
	}

	.flame {
		color: var(--dim);
	}

	.flame.lit {
		color: #ff8a3d;
		filter: drop-shadow(0 0 8px #ff8a3d);
	}

	.freeze {
		color: var(--dim);
		opacity: 0.5;
	}

	.freeze.have {
		color: #7dd3fc;
		opacity: 1;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}

	.tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding: 14px 8px;
	}

	.tile b {
		font-size: 1.6rem;
		font-weight: 800;
	}

	.gold {
		color: var(--gold);
	}

	.bar {
		display: flex;
		height: 8px;
		margin-top: 5px;
		border-radius: 999px;
		overflow: hidden;
		background: rgba(255, 255, 255, 0.08);
	}

	.bar i {
		transition: width 0.6s ease;
	}

	.k {
		background: var(--good);
	}

	.l {
		background: var(--gold);
	}

	.setting {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		padding: 12px 0;
		border-top: 1px solid var(--line);
	}

	.block {
		display: block;
	}

	.seg {
		display: flex;
		padding: 3px;
		border-radius: 999px;
		background: rgba(0, 0, 0, 0.3);
		border: 1px solid var(--line);
	}

	.seg button {
		min-width: 44px;
		min-height: 36px;
		padding: 0 12px;
		border-radius: 999px;
		font-weight: 700;
		font-size: 0.9rem;
		color: var(--mute);
	}

	.seg button.on {
		color: #06101c;
		background: linear-gradient(120deg, var(--accent), var(--accent-2));
	}

	.btn {
		min-height: 40px;
		font-size: 0.9rem;
	}

	.danger {
		background: var(--bad);
		color: #1b0509;
		border: 0;
	}

	.about {
		display: block;
		text-align: center;
		padding: 10px;
	}
</style>
