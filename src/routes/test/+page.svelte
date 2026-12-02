<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { buzz, canSpeak, sfx, speak } from '#lib/audio.ts';
	import { chrome } from '#lib/chrome.svelte.ts';
	import { bandHue, bandRange, loadLists, loadWords, shortGloss } from '#lib/data.ts';
	import { fx, pulse } from '#lib/fx.ts';
	import { PER_BAND, sample, shouldStop, summarise, type Answer } from '#lib/placement.ts';
	import { choices } from '#lib/session.ts';
	import { app, init, t, tierName } from '#lib/state.svelte.ts';
	import { dayNumber } from '#lib/time.ts';
	import type { ListMeta, Placement, Word } from '#lib/types.ts';

	const speech = canSpeak();

	let lists = $state<ListMeta[]>([]);
	let words: Word[] = [];
	let ready = $state(false);
	let failed = $state(false);
	let phase = $state<'welcome' | 'intro' | 'run' | 'result'>('welcome');
	let band = $state(1);
	let queue = $state.raw<Word[]>([]);
	let at = $state(0);
	let options = $state.raw<Word[]>([]);
	let picked = $state<string | null>(null);
	let locked = $state(false);
	let answered = $state(0);
	let result = $state<Placement | null>(null);
	let bands: Answer[][] = [];
	let next = '/';
	let timer: ReturnType<typeof setTimeout> | undefined;

	const core = $derived(lists.find((item) => item.id === 'ngsl') ?? lists[0]);
	const word = $derived(queue[at]);
	const total = $derived(core ? core.bands * PER_BAND : 0);
	const extras = $derived(lists.filter((item) => item.id !== core?.id));

	onMount(() => {
		chrome.immersive = true;
		fx.hue = 196;
		// Only same-site paths are accepted as the place to return to.
		const wanted = new URLSearchParams(location.search).get('next') ?? '/';
		next = /^\/(?!\/)/.test(wanted) ? wanted : '/';
		(async () => {
			await init();
			// Returning players retaking the test skip the first-visit welcome.
			if (app.profile.onboarded) phase = 'intro';
			lists = await loadLists();
			words = await loadWords('ngsl');
			ready = true;
		})().catch(() => (failed = true));
	});

	onDestroy(() => {
		clearTimeout(timer);
		chrome.immersive = false;
	});

	function ask() {
		picked = null;
		locked = false;
		options = choices(queue[at], words);
		if (app.profile.sound) speak(queue[at].w);
	}

	function begin() {
		bands = [[]];
		band = 1;
		at = 0;
		answered = 0;
		queue = sample(words, 1);
		phase = 'run';
		sfx.tap();
		ask();
	}

	function answer(option: Word | null) {
		if (locked || !word) return;
		locked = true;
		picked = option?.w ?? '';
		const verdict: Answer = !option ? 'unsure' : option.w === word.w ? 'right' : 'wrong';
		bands[band - 1].push(verdict);
		answered += 1;
		if (verdict === 'right') {
			sfx.right();
			pulse(1);
		} else if (verdict === 'wrong') {
			sfx.wrong();
			buzz(40);
		} else sfx.tap();
		timer = setTimeout(advance, verdict === 'right' ? 450 : 900);
	}

	function advance() {
		if (at + 1 < queue.length) {
			at += 1;
			return ask();
		}
		if (shouldStop(bands[band - 1]) || band >= core.bands) return finish();
		band += 1;
		bands.push([]);
		queue = sample(words, band);
		at = 0;
		ask();
	}

	function finish() {
		const placement = summarise(core, bands, dayNumber());
		result = placement;
		app.profile.placement = placement;
		app.profile.startBand = { ...app.profile.startBand, [core.id]: placement.startBand };
		app.profile.onboarded = true;
		phase = 'result';
		fx.hue = bandHue(placement.startBand);
		sfx.win();
		pulse(3);
	}

	function leave() {
		clearTimeout(timer);
		app.profile.onboarded = true;
		void goto(next, { replaceState: true });
	}

	function keys(event: KeyboardEvent) {
		if (phase !== 'run' || locked || event.metaKey || event.ctrlKey || event.altKey) return;
		if (/^[1-4]$/.test(event.key)) {
			const option = options[Number(event.key) - 1];
			if (option) answer(option);
		} else if (event.key === '5' || event.key === '0') answer(null);
	}
</script>

<svelte:window onkeydown={keys} />

<svelte:head>
	<title>{t('词汇量测试', 'Vocabulary test')} · Wordwave 词浪</title>
	<meta name="description" content="两三分钟的词汇量测试：按 NGSL 词频分段抽词，估算你认识多少核心英语单词，并给出合适的学习起点。" />
</svelte:head>

<div class="page" style="--hue:{phase === 'run' ? bandHue(band) : phase === 'result' && result ? bandHue(result.startBand) : 196}">
	{#if phase === 'welcome'}
		<section class="intro rise" data-testid="welcome">
			<p class="kicker">{t('欢迎来到 Wordwave 词浪', 'Welcome to Wordwave')}</p>
			<h1><span class="grad">{t('只学高频词，就够用了', 'High-frequency words are all you need')}</span></h1>
			<p class="muted">
				{t(
					'我们只专注一件事：英语里最常用的高频词。说好、写好英语，不需要背上万个单词，把最常用的这一小部分真正掌握就够了。',
					'We focus on one thing: the words English uses most. To speak and write well you do not need tens of thousands of words, only a firm grasp of the small set that does most of the work.'
				)}
			</p>
			<ul class="facts">
				<li><Icon name="star" size={18} /> {t('2,809 个核心词，覆盖日常英语约 92% 的内容', '2,809 core words cover about 92% of general English')}</li>
				<li><Icon name="speaker" size={18} /> {t('720 个口语词，覆盖日常对话约 90%', '720 spoken words cover about 90% of everyday conversation')}</li>
				<li><Icon name="flame" size={18} /> {t('每天一题挑战，加几分钟学习；答错的词进生词本反复练', 'One challenge a day plus a few minutes of study; words you miss go to a notebook for extra practice')}</li>
			</ul>
			<div>
				<p class="tiny muted label">{t('选择你每天要学的词库（之后可以随时换）', 'Choose the library you want to study each day (you can change it later)')}</p>
				<div class="libs">
					{#each lists as item (item.id)}
						<button class="lib" class:on={item.id === app.profile.list} onclick={() => (app.profile.list = item.id)} data-testid="welcome-{item.id}">
							<b>{app.profile.lang === 'zh' ? item.zh : item.name}</b>
							<span class="tiny muted">{item.count.toLocaleString('en-US')} {t('词', 'words')}</span>
						</button>
					{/each}
				</div>
			</div>
			<button class="btn primary big block" onclick={() => (phase = 'intro')} disabled={!ready} data-testid="welcome-next">
				{t('下一步：测测词汇量', 'Next: find your level')}
				<Icon name="next" size={20} />
			</button>
		</section>
	{:else if phase === 'intro'}
		<section class="intro rise">
			<p class="kicker">{t('第一次来？', 'First time here?')}</p>
			<h1><span class="grad">{t('先测测你的词汇量', 'Find your level first')}</span></h1>
			<p class="muted">
				{t(
					'从最常用的 2,809 个核心词里按词频分段抽词，每段 5 个。看英文选中文意思，不认识就点“不认识”，不要猜。',
					'We sample the 2,809 core words band by band, five words each. Pick the meaning of each word, and tap “I don’t know” instead of guessing.'
				)}
			</p>
			<ul class="facts">
				<li><Icon name="clock" size={18} /> {t('2–3 分钟，最多 30 题', '2–3 minutes, 30 questions at most')}</li>
				<li><Icon name="bulb" size={18} /> {t('越往后越难，答不上来会提前结束', 'It gets harder, and ends early once the words run past you')}</li>
				<li><Icon name="check" size={18} /> {t('结果用来决定新词从哪一段学起', 'The result sets where your new words start')}</li>
			</ul>
			{#if failed}
				<p class="bad">{t('词表加载失败，请刷新重试', 'Could not load the words. Please refresh.')}</p>
			{/if}
			<div class="stack">
				<button class="btn primary big block" onclick={begin} disabled={!ready} data-testid="start-test">
					<Icon name="play" size={20} fill />
					{t('开始测试', 'Start the test')}
				</button>
				<button class="btn block" onclick={leave} data-testid="skip-test">{t('跳过，直接开始', 'Skip for now')}</button>
			</div>
			<p class="tiny muted">{t('之后可以在“我”里随时重测。', 'You can retake it any time from the Me tab.')}</p>
		</section>
	{:else if phase === 'run' && word}
		<div class="bar">
			<button class="icon" onclick={leave} aria-label={t('退出测试', 'Leave the test')}><Icon name="close" size={22} /></button>
			<div class="track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
				<i style="width:{(answered / total) * 100}%"></i>
			</div>
			<span class="chip">{t('频段', 'Band')} {band}</span>
		</div>

		{#key band + ':' + at}
			<div class="stage rise">
				<p class="tag">{t('选出意思', 'Pick the meaning')} · {at + 1} / {queue.length}</p>
				<div class="prompt">
					<h2 class="target" data-testid="test-word">{word.w}</h2>
					{#if speech}
						<button class="say" onclick={() => speak(word.w)} aria-label={t('朗读', 'Listen')}><Icon name="speaker" size={22} /></button>
					{/if}
				</div>
				<div class="options">
					{#each options as option, index (option.w)}
						<button
							class="option"
							class:good={locked && option.w === word.w}
							class:bad={locked && picked === option.w && option.w !== word.w}
							disabled={locked}
							onclick={() => answer(option)}
							data-testid={option.w === word.w ? 'test-right' : 'test-wrong'}
						>
							<span class="key">{index + 1}</span>
							<span>{shortGloss(option.zh)}</span>
						</button>
					{/each}
					<button class="option unsure" disabled={locked} onclick={() => answer(null)} data-testid="test-unsure">
						<span class="key">5</span>
						<span>{t('不认识', 'I don’t know')}</span>
					</button>
				</div>
			</div>
		{/key}
	{:else if phase === 'result' && result && core}
		<section class="result rise" data-testid="test-result">
			<p class="kicker">{t('你的词汇量水平', 'Your vocabulary level')}</p>
			<h1 class="grad" data-testid="test-tier">{tierName(result.tier)}</h1>
			<p class="estimate">
				{t('约认识', 'You know about')} <b data-testid="test-estimate">{result.estimate.toLocaleString('en-US')}</b>
				/ {core.count.toLocaleString('en-US')} {t('个核心词', 'core words')}
			</p>

			<div class="card rows">
				{#each Array.from({ length: core.bands }, (_, i) => i + 1) as n (n)}
					{@const score = result.scores[n - 1]}
					<div class="line" class:untested={score === undefined} style="--hue:{bandHue(n)}">
						<span class="tiny">{t('频段', 'Band')} {n} <span class="muted">· {bandRange(core, n)}</span></span>
						<div class="meter"><i style="width:{((score ?? 0) / PER_BAND) * 100}%"></i></div>
						<span class="tiny score">{score === undefined ? t('未测', 'not tested') : score + ' / ' + PER_BAND}</span>
					</div>
				{/each}
			</div>

			{#if result.mastered}
				<p class="muted">
					{t(
						'核心词基本都认识了。选一个进阶词表继续，或留在核心词表查漏补缺。',
						'You know the core list well. Pick a specialised list to move on, or stay with the core list to fill the gaps.'
					)}
				</p>
				<div class="pick">
					{#each [core, ...extras] as item (item.id)}
						<button class="chip" class:on={item.id === app.profile.list} onclick={() => (app.profile.list = item.id)}>
							{app.profile.lang === 'zh' ? item.zh : item.name}
						</button>
					{/each}
				</div>
			{:else}
				<p class="muted">
					{t(
						`新词会从频段 ${result.startBand}（第 ${bandRange(core, result.startBand)} 个词）开始，前面的不再重复教。可以在“学”里随时调整。`,
						`New words will start from band ${result.startBand} (words ${bandRange(core, result.startBand)}), skipping what you already know. You can change this any time in Learn.`
					)}
				</p>
			{/if}

			<div class="stack">
				<button class="btn primary big block" onclick={leave} data-testid="test-done">
					{t('开始吧', 'Let’s go')}
					<Icon name="next" size={20} />
				</button>
				<button class="btn block" onclick={begin}>{t('再测一次', 'Take it again')}</button>
			</div>
		</section>
	{/if}
</div>

<style>
	.page {
		height: 100dvh;
		max-width: 560px;
		margin: 0 auto;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		padding: max(18px, env(safe-area-inset-top)) 18px max(24px, env(safe-area-inset-bottom));
	}

	.intro,
	.result {
		margin: auto 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.label {
		margin-bottom: 8px;
	}

	.libs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
		gap: 8px;
	}

	.lib {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
		padding: 10px 14px;
		border-radius: 16px;
		text-align: left;
		background: var(--glass);
		border: 1px solid var(--line);
	}

	.lib.on {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	.kicker {
		font-size: 0.85rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--mute);
		font-weight: 700;
	}

	h1 {
		font-size: 2.3rem;
		font-weight: 800;
		line-height: 1.15;
	}

	.facts {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.facts li {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--accent);
	}

	.bad {
		color: var(--bad);
	}

	.bar {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.icon {
		width: 42px;
		height: 42px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--glass);
		border: 1px solid var(--line);
		flex: none;
	}

	.track {
		flex: 1;
		height: 10px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.1);
		overflow: hidden;
	}

	.track i {
		display: block;
		height: 100%;
		border-radius: 999px;
		background: linear-gradient(90deg, var(--accent), var(--accent-2));
		transition: width 0.4s ease;
	}

	.stage {
		margin: auto 0;
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 24px 0;
	}

	.tag {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--mute);
		letter-spacing: 0.06em;
	}

	.prompt {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.target {
		font-size: 2.6rem;
		font-weight: 800;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}

	.say {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--glass);
		border: 1px solid var(--line);
		color: var(--accent);
		flex: none;
	}

	.options {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.option {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 10px 16px;
		border-radius: 16px;
		text-align: left;
		background: var(--glass);
		border: 1px solid var(--line);
		font-weight: 600;
		transition:
			transform 0.12s ease,
			background 0.2s ease;
	}

	.option:active:not(:disabled) {
		transform: scale(0.98);
	}

	.option.good {
		background: rgba(74, 222, 128, 0.18);
		border-color: var(--good);
	}

	.option.bad {
		background: rgba(255, 107, 129, 0.18);
		border-color: var(--bad);
	}

	.option.unsure {
		color: var(--mute);
		border-style: dashed;
	}

	.key {
		width: 26px;
		height: 26px;
		border-radius: 8px;
		display: grid;
		place-items: center;
		background: rgba(255, 255, 255, 0.1);
		font-size: 0.8rem;
		color: var(--mute);
		flex: none;
	}

	.estimate {
		font-size: 1.05rem;
	}

	.estimate b {
		font-size: 1.5rem;
		color: var(--accent);
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.line {
		display: grid;
		grid-template-columns: 9.5em 1fr 4.5em;
		align-items: center;
		gap: 10px;
	}

	.line.untested {
		opacity: 0.45;
	}

	.meter {
		height: 8px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.1);
		overflow: hidden;
	}

	.meter i {
		display: block;
		height: 100%;
		border-radius: 999px;
		background: linear-gradient(90deg, var(--accent), var(--accent-2));
	}

	.score {
		text-align: right;
		color: var(--mute);
	}

	.pick {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
</style>
