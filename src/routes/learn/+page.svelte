<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import Confetti from '#lib/components/Confetti.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import LetterBuild from '#lib/components/LetterBuild.svelte';
	import MatchPairs from '#lib/components/MatchPairs.svelte';
	import Ring from '#lib/components/Ring.svelte';
	import WordCard from '#lib/components/WordCard.svelte';
	import { buzz, canSpeak, sfx, speak } from '#lib/audio.ts';
	import { chrome } from '#lib/chrome.svelte.ts';
	import { bandHue, bandRange, loadLists, loadWords, shortGloss } from '#lib/data.ts';
	import { fx, pulse } from '#lib/fx.ts';
	import { buildDrill, buildPlan, choices, DRILL_ROUND, isCorrect, type Step } from '#lib/session.ts';
	import { slug } from '#lib/slug.ts';
	import { DRILL_NEED, drilled, inNotebook, introduce, markKnown, miss, review } from '#lib/srs.ts';
	import {
		addXp,
		app,
		countIntroduced,
		introducedToday,
		logReview,
		markPlayedToday,
		progressOf,
		saveProgress,
		t
	} from '#lib/state.svelte.ts';
	import { dayNumber } from '#lib/time.ts';
	import type { ListMeta, Word } from '#lib/types.ts';

	const EXTRA = 5;
	const today = dayNumber();
	const speech = canSpeak();

	let lists = $state<ListMeta[]>([]);
	let words = $state<Word[]>([]);
	let phase = $state<'lobby' | 'run' | 'done'>('lobby');

	let steps = $state.raw<Step[]>([]);
	let at = $state(0);
	let answer = $state('');
	let options = $state.raw<Word[]>([]);
	let picked = $state<string | null>(null);
	let feedback = $state<null | { ok: boolean }>(null);
	let combo = $state(0);
	let bestCombo = $state(0);
	let asked = $state(0);
	let right = $state(0);
	let earned = $state(0);
	let learned = $state<Word[]>([]);
	let reviewed = $state(0);
	let missedWords = $state<Word[]>([]);
	let drilling = $state(false);
	let input = $state<HTMLInputElement | null>(null);
	let proceed = $state<HTMLButtonElement | null>(null);
	let startedAt = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const list = $derived(lists.find((item) => item.id === app.profile.list));
	const startBand = $derived(app.profile.startBand[app.profile.list] ?? 1);
	const newLeft = $derived(Math.max(0, app.profile.newPerDay - introducedToday()));
	const plan = $derived(buildPlan(words, app.progress, today, startBand, newLeft, speech));
	const known = $derived(words.filter((word) => app.progress[word.w]?.state === 'known').length);
	const notebook = $derived(words.filter((word) => inNotebook(app.progress[word.w])));
	const learning = $derived(words.filter((word) => app.progress[word.w]?.state === 'learning').length);
	const step = $derived(steps[at]);
	const picking = $derived(step?.kind === 'exercise' && ['choice', 'pick_en', 'cloze_pick', 'listen'].includes(step.mode));
	const cloze = $derived.by(() => {
		if (!step?.word.ex) return null;
		const [en, zh, start, length] = step.word.ex;
		return { before: en.slice(0, start), hit: en.slice(start, start + length), after: en.slice(start + length), zh };
	});
	const target = $derived(step ? (step.mode === 'cloze' && cloze ? cloze.hit : step.word.w) : '');

	$effect(() => {
		const id = app.profile.list;
		if (!app.ready) return;
		void loadWords(id).then((data) => (words = data));
	});

	onMount(() => {
		fx.hue = 262;
		void loadLists().then((data) => (lists = data));
	});

	onDestroy(() => {
		clearTimeout(timer);
		chrome.immersive = false;
	});

	function begin(extra = 0) {
		const built = extra ? buildPlan(words, app.progress, today, startBand, extra, speech) : plan;
		run(built.steps, false);
	}

	function run(queue: Step[], drill: boolean) {
		if (!queue.length) return;
		steps = queue;
		drilling = drill;
		at = 0;
		combo = bestCombo = asked = right = earned = reviewed = 0;
		learned = [];
		missedWords = [];
		phase = 'run';
		chrome.immersive = true;
		sfx.tap();
		void enter();
	}

	async function enter() {
		clearTimeout(timer);
		feedback = null;
		answer = '';
		picked = null;
		const current = steps[at];
		if (!current) return finish();
		startedAt = Date.now();
		if (current.kind === 'exercise') options = choices(current.word, words);
		const heard = current.kind === 'intro' || current.mode === 'spell_audio' || current.mode === 'listen';
		if (app.profile.sound && heard) speak(current.word.w);
		await tick();
		input?.focus();
	}

	function next() {
		at += 1;
		void enter();
	}

	function gotIt() {
		const current = step;
		saveProgress([introduce(progressOf(current.word.w), today)]);
		countIntroduced(1);
		learned = [...learned, current.word];
		sfx.tap();
		next();
	}

	function alreadyKnown() {
		const current = step;
		saveProgress([markKnown(progressOf(current.word.w), today)]);
		steps = steps
			.map((item, index) =>
				index > at && item.group ? { ...item, group: item.group.filter((word) => word.w !== current.word.w) } : item
			)
			.filter((item, index) => index <= at || (item.group ? item.group.length > 1 : item.word.w !== current.word.w));
		sfx.right();
		next();
	}

	/** A wrong answer puts the word in the notebook for extra practice. */
	function note(word: Word) {
		saveProgress([miss(progressOf(word.w), today)]);
		if (!missedWords.includes(word)) missedWords = [...missedWords, word];
	}

	function matched(missed: string[]) {
		const group = step.group ?? [];
		const wrong = group.filter((word) => missed.includes(word.w));
		asked += group.length;
		right += group.length - wrong.length;
		combo = wrong.length ? 0 : combo + 1;
		bestCombo = Math.max(bestCombo, combo);
		earned += group.length;
		addXp(group.length);
		wrong.forEach(note);
		if (wrong.length) {
			const copy = steps.slice();
			copy.splice(at + 1, 0, ...wrong.map((word): Step => ({ kind: 'exercise', word, mode: 'choice', review: false, first: false })));
			steps = copy;
		}
		pulse(wrong.length ? 1 : 2);
		timer = setTimeout(next, 600);
	}

	function grade(ok: boolean) {
		const current = step;
		if (feedback) return;
		feedback = { ok };
		asked += 1;
		if (current.first) {
			const before = progressOf(current.word.w);
			if (current.review) {
				saveProgress([review(before, ok, current.mode, today)]);
				reviewed += 1;
			} else if (ok && current.mode === 'type_zh') {
				saveProgress([{ ...before, typedCorrect: before.typedCorrect + 1, lastSeen: today }]);
			}
			logReview({ w: current.word.w, source: 'review', mode: current.mode, correct: ok, ms: Date.now() - startedAt });
		}
		if (ok) {
			if (current.drill && current.first) saveProgress([drilled(progressOf(current.word.w))]);
			right += 1;
			combo += 1;
			bestCombo = Math.max(bestCombo, combo);
			const gain = (current.first ? 2 : 1) + (combo > 0 && combo % 5 === 0 ? 3 : 0);
			earned += gain;
			addXp(gain);
			sfx.right();
			pulse(combo % 5 === 0 ? 2 : 1);
			timer = setTimeout(next, 750);
		} else {
			combo = 0;
			note(current.word);
			sfx.wrong();
			buzz(60);
			const again: Step = { ...current, first: false };
			const copy = steps.slice();
			copy.splice(Math.min(at + 4, copy.length), 0, again);
			steps = copy;
			if (app.profile.sound) speak(current.word.w);
			void tick().then(() => proceed?.focus());
		}
	}

	function choose(option: Word) {
		if (feedback) return;
		picked = option.w;
		grade(option.w === step.word.w);
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (feedback || !answer.trim()) return;
		grade(isCorrect(step, answer));
	}

	function finish() {
		const bonus = 10;
		earned += bonus;
		addXp(bonus);
		markPlayedToday();
		phase = 'done';
		chrome.immersive = false;
		sfx.win();
		pulse(3);
	}

	function quit() {
		clearTimeout(timer);
		chrome.immersive = false;
		phase = 'lobby';
	}

	function keys(event: KeyboardEvent) {
		if (phase !== 'run' || !step || event.metaKey || event.ctrlKey || event.altKey) return;
		if (event.key === 'Escape') return quit();
		if (picking && !feedback && /^[1-4]$/.test(event.key)) {
			const option = options[Number(event.key) - 1];
			if (option) choose(option);
		}
	}

	function setBand(band: number) {
		app.profile.startBand = { ...app.profile.startBand, [app.profile.list]: band };
	}
</script>

<svelte:window onkeydown={keys} />

<svelte:head>
	<title>{t('学单词', 'Learn')} · Wordwave 词浪</title>
</svelte:head>

{#if phase === 'lobby'}
	<header class="rise">
		<p class="tiny muted">{list ? (app.profile.lang === 'zh' ? list.zh : list.name) : ' '}</p>
		<h1>{t('今日学习', "Today's session")}</h1>
	</header>

	<section class="hero card rise" style="animation-delay:.05s">
		<Ring value={words.length ? known / words.length : 0} size={132} stroke={11}>
			<div>
				<b class="num grad">{known}</b>
				<p class="tiny muted">/ {words.length} {t('已掌握', 'known')}</p>
			</div>
		</Ring>
		<div class="counts">
			<div class="count">
				<b>{plan.reviews}</b>
				<span class="tiny muted">{t('待复习', 'to review')}</span>
			</div>
			<div class="count">
				<b>{plan.fresh}</b>
				<span class="tiny muted">{t('新词', 'new words')}</span>
			</div>
			<div class="count">
				<b>{learning}</b>
				<span class="tiny muted">{t('学习中', 'in progress')}</span>
			</div>
		</div>
	</section>

	<section class="stack rise" style="animation-delay:.1s">
		{#if plan.steps.length}
			<button class="btn primary big block" onclick={() => begin()} data-testid="start">
				<Icon name="play" size={20} fill />
				{t('开始学习', 'Start session')}
				<span class="eta">≈ {Math.max(1, Math.round(plan.steps.length / 5))} {t('分钟', 'min')}</span>
			</button>
		{:else if words.length}
			<div class="card clear">
				<Icon name="check" size={26} />
				<div>
					<b>{t('今天的任务完成了', 'All done for today')}</b>
					<p class="tiny muted">{t('明天会有新的复习。想多学一点也可以。', 'Reviews come back tomorrow. You can learn a few more now.')}</p>
				</div>
			</div>
			<button class="btn block" onclick={() => begin(EXTRA)} data-testid="more">
				<Icon name="spark" size={18} />
				{t('再学 5 个新词', 'Learn 5 more words')}
			</button>
		{/if}
		<a class="btn block" href="/play/">
			<Icon name="grid" size={18} />
			{t('去玩今日一题', "Play today's puzzle")}
		</a>
	</section>

	<section class="card notebook rise" style="animation-delay:.12s" data-testid="notebook">
		<div class="spread">
			<h2>{t('生词本', 'Notebook')}</h2>
			<b class="tally" class:empty={!notebook.length} data-testid="notebook-count">{notebook.length}</b>
		</div>
		<p class="muted">
			{t(
				`答错的词会自动收进这里。在生词练习里答对 ${DRILL_NEED} 次，才会移出。`,
				`Words you get wrong are collected here. Each one leaves after ${DRILL_NEED} correct answers in notebook practice.`
			)}
		</p>
		{#if notebook.length}
			<div class="learned left">
				{#each notebook.slice(0, 12) as word (word.w)}
					<a class="chip" href="/word/{slug(word.w)}/">{word.w}</a>
				{/each}
				{#if notebook.length > 12}<span class="chip">+{notebook.length - 12}</span>{/if}
			</div>
			<button class="btn primary block" onclick={() => run(buildDrill(words, app.progress, speech && app.profile.sound), true)} data-testid="drill">
				<Icon name="flame" size={18} fill />
				{t('练习生词', 'Practise these')}
				{#if notebook.length > DRILL_ROUND}<span class="eta">{DRILL_ROUND} {t('个一组', 'at a time')}</span>{/if}
			</button>
		{/if}
	</section>

	{#if list}
		<section class="rise" style="animation-delay:.15s">
			<div class="head">
				<h2>{t('从哪个频段开始学新词', 'Start new words from')}</h2>
				<p class="tiny muted">
					{t('前面的词已经熟了？直接跳到更靠后的频段。', 'Know the common ones already? Skip ahead to a rarer band.')}
				</p>
			</div>
			<div class="bands">
				{#each Array.from({ length: list.bands }, (_, i) => i + 1) as band (band)}
					<button
						class="chip"
						class:on={band === startBand}
						style="--hue:{bandHue(band)}"
						onclick={() => setBand(band)}
					>
						{t('频段', 'Band')} {band} · {bandRange(list, band)}
					</button>
				{/each}
			</div>
		</section>
	{/if}

	<section class="how card rise" style="animation-delay:.2s">
		<h2>{t('怎么算“掌握”', 'What counts as known')}</h2>
		<p class="muted">
			{t(
				'先认识，再选义、配对，然后看中文拼出英文。之后用选词填空、字母拼词、听写等不同题型，按 1、3、7、14、30、60 天间隔复习；答错回到第一格。连续通过并至少拼对过一次，才算掌握。在游戏里拼出的词会优先进入这里。',
				'Meet the word, pick its meaning, pair it up, then type it from the Chinese. Reviews use a mix of forms (pick the word, build it from letters, dictation) and return after 1, 3, 7, 14, 30 and 60 days; a miss sends the word back to the start. A word is known once it passes those reviews and you have typed it correctly at least once. Words you find in puzzles are queued here first.'
			)}
		</p>
	</section>
{:else if phase === 'run' && step}
	<div class="run" style="--hue:{bandHue(step.word.b)}">
		<div class="bar">
			<button class="icon" onclick={quit} aria-label={t('退出', 'Quit')}><Icon name="close" size={22} /></button>
			<div class="track" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={at}>
				<i style="width:{(at / steps.length) * 100}%"></i>
			</div>
			<span class="combo" class:hot={combo >= 3}>
				<Icon name="flame" size={18} fill />
				{combo}
			</span>
		</div>

		{#key at}
			<div class="stage rise">
				{#if step.kind === 'intro'}
					<p class="tag">{t('新词', 'New word')}</p>
					<WordCard word={step.word} {list} />
					<div class="stack actions">
						<button class="btn primary big block" bind:this={proceed} onclick={gotIt} data-testid="got-it">
							{t('记住了', 'Got it')}
							<Icon name="next" size={20} />
						</button>
						<button class="btn block" onclick={alreadyKnown}>
							<Icon name="check" size={18} />
							{t('这个词我早就会', 'I already know this')}
						</button>
					</div>
				{:else if step.kind === 'match' && step.group}
					<p class="tag">{t('配对', 'Match the pairs')}</p>
					<p class="muted">{t('点一个单词，再点它的意思', 'Tap a word, then its meaning')}</p>
					<MatchPairs words={step.group} ondone={matched} />
				{:else}
					{#if picking}
						{#if step.mode === 'choice'}
							<p class="tag">{t('选出意思', 'Pick the meaning')}</p>
							<div class="prompt">
								<h2 class="target">{step.word.w}</h2>
								{#if speech}
									<button class="say" onclick={() => speak(step.word.w)} aria-label={t('朗读', 'Listen')}>
										<Icon name="speaker" size={22} />
									</button>
								{/if}
							</div>
						{:else if step.mode === 'listen'}
							<p class="tag">{t('听音选义', 'Listen and pick the meaning')}</p>
							<button class="listen" onclick={() => speak(step.word.w)} aria-label={t('再听一遍', 'Play again')}>
								<Icon name="speaker" size={44} />
							</button>
							{#if feedback}<h2 class="target small">{step.word.w}</h2>{/if}
						{:else if step.mode === 'cloze_pick' && cloze}
							<p class="tag">{t('选词填空', 'Pick the missing word')}</p>
							<p class="sentence">
								{cloze.before}<span class="gap" class:filled={!!feedback}
									>{feedback ? cloze.hit : '_'.repeat(Math.max(3, cloze.hit.length))}</span
								>{cloze.after}
							</p>
							<p class="muted">{cloze.zh}</p>
						{:else}
							<p class="tag">{t('看中文，选英文', 'Pick the English word')}</p>
							<p class="gloss zh-gloss">{step.word.zh}</p>
						{/if}
						<div class="options" class:words={step.mode === 'pick_en' || step.mode === 'cloze_pick'}>
							{#each options as option, index (option.w)}
								<button
									class="option"
									class:good={feedback && option.w === step.word.w}
									class:bad={feedback && picked === option.w && option.w !== step.word.w}
									disabled={!!feedback}
									onclick={() => choose(option)}
									data-testid={option.w === step.word.w ? 'option-right' : 'option-wrong'}
								>
									<span class="key">{index + 1}</span>
									<span>{step.mode === 'pick_en' || step.mode === 'cloze_pick' ? option.w : shortGloss(option.zh)}</span>
								</button>
							{/each}
						</div>
					{:else if step.mode === 'build'}
						<p class="tag">{t('字母拼词', 'Build the word')}</p>
						<p class="gloss zh-gloss">{step.word.zh}</p>
						<LetterBuild
							word={step.word.w}
							verdict={feedback ? (feedback.ok ? 'good' : 'bad') : null}
							ondone={(built) => grade(built === step.word.w)}
						/>
						{#if !feedback}
							<button class="skip tiny muted" onclick={() => grade(false)}>{t('想不起来', "I don't remember")}</button>
						{/if}
					{:else}
						{#if step.mode === 'type_zh'}
							<p class="tag">{t('看中文，拼英文', 'Type the English word')}</p>
							<p class="gloss zh-gloss">{step.word.zh}</p>
						{:else if step.mode === 'cloze' && cloze}
							<p class="tag">{t('补全句子', 'Complete the sentence')}</p>
							<p class="sentence">
								{cloze.before}<span class="gap" class:filled={!!feedback}
									>{feedback ? cloze.hit : '_'.repeat(Math.max(3, cloze.hit.length))}</span
								>{cloze.after}
							</p>
							<p class="muted">{cloze.zh}</p>
							<p class="tiny muted">{shortGloss(step.word.zh)}</p>
						{:else}
							<p class="tag">{t('听音拼写', 'Spell what you hear')}</p>
							<button class="listen" onclick={() => speak(step.word.w)} aria-label={t('再听一遍', 'Play again')}>
								<Icon name="speaker" size={44} />
							</button>
							<p class="tiny muted">{shortGloss(step.word.zh)}</p>
						{/if}
						<form onsubmit={submit} class="entry" class:good={feedback?.ok} class:bad={feedback && !feedback.ok}>
							<input
								bind:this={input}
								bind:value={answer}
								readonly={!!feedback}
								autocomplete="off"
								autocapitalize="off"
								autocorrect="off"
								spellcheck="false"
								enterkeyhint="done"
								inputmode="text"
								aria-label={t('你的答案', 'Your answer')}
								placeholder={target.length + ' ' + t('个字母', 'letters')}
								data-testid="answer"
								data-target={target}
							/>
							{#if !feedback}
								<button class="btn primary" type="submit" disabled={!answer.trim()}>
									<Icon name="check" size={20} />
								</button>
							{/if}
						</form>
						{#if !feedback}
							<button class="skip tiny muted" onclick={() => grade(false)}>{t('想不起来', "I don't remember")}</button>
						{/if}
					{/if}

					{#if feedback?.ok}
						<p class="verdict good"><Icon name="check" size={22} /> {combo >= 3 ? combo + ' ' + t('连对', 'in a row') : t('正确', 'Correct')}</p>
					{:else if feedback}
						<div class="fix rise">
							<p class="verdict bad">{t('正确答案', 'The answer')}</p>
							<WordCard word={step.word} compact />
							<button class="btn primary big block" bind:this={proceed} onclick={next} data-testid="continue">
								{t('继续', 'Continue')}
								<Icon name="next" size={20} />
							</button>
							<p class="tiny muted">{t('已加入生词本，稍后会再问一次', 'Added to your notebook. It will come back in a moment')}</p>
						</div>
					{/if}
				{/if}
			</div>
		{/key}
	</div>
{:else if phase === 'done'}
	<Confetti />
	<section class="done rise" data-testid="learn-done">
		<p class="tiny muted">{t('学习完成', 'Session complete')}</p>
		<h1 class="grad">{right === asked ? t('全对！', 'Flawless!') : t('干得好', 'Nicely done')}</h1>
		<div class="stats">
			<div class="count card"><b>{asked ? Math.round((right / asked) * 100) : 100}%</b><span class="tiny muted">{t('正确率', 'accuracy')}</span></div>
			<div class="count card"><b>{learned.length}</b><span class="tiny muted">{t('新词', 'new words')}</span></div>
			<div class="count card"><b>{reviewed}</b><span class="tiny muted">{t('复习', 'reviewed')}</span></div>
			<div class="count card"><b>{bestCombo}</b><span class="tiny muted">{t('最高连对', 'best combo')}</span></div>
		</div>
		<p class="xp"><Icon name="star" size={18} fill /> +{earned} XP</p>
		{#if learned.length}
			<div class="learned">
				{#each learned as word (word.w)}
					<a class="chip" href="/word/{slug(word.w)}/">{word.w}</a>
				{/each}
			</div>
			<p class="tiny muted">{t('这些词明天回来复习。', 'These come back for review tomorrow.')}</p>
		{/if}
		{#if missedWords.length}
			<div class="card missed" data-testid="missed">
				<p class="tiny">{t('答错的词已加入生词本', 'Missed words went to your notebook')}</p>
				<div class="learned">
					{#each missedWords as word (word.w)}
						<a class="chip" href="/word/{slug(word.w)}/">{word.w}</a>
					{/each}
				</div>
			</div>
		{:else if drilling}
			<p class="tiny muted">
				{notebook.length
					? t(`生词本还剩 ${notebook.length} 个词。`, `${notebook.length} words left in your notebook.`)
					: t('生词本清空了！', 'Your notebook is empty!')}
			</p>
		{/if}
		<div class="stack">
			<a class="btn primary big block" href="/play/">
				<Icon name="grid" size={20} />
				{t('去玩一局', 'Play a puzzle')}
			</a>
			<button class="btn block" onclick={() => (phase = 'lobby')}>{t('返回', 'Back')}</button>
		</div>
	</section>
{/if}

<style>
	header {
		margin-bottom: 16px;
	}

	h1 {
		font-size: 1.9rem;
		font-weight: 800;
	}

	h2 {
		font-size: 1.05rem;
		font-weight: 800;
	}

	section {
		margin-bottom: 18px;
	}

	.hero {
		display: flex;
		align-items: center;
		gap: 18px;
	}

	.num {
		font-size: 2.1rem;
		font-weight: 800;
		display: block;
	}

	.counts {
		flex: 1;
		display: grid;
		gap: 10px;
	}

	.count {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.count b {
		font-size: 1.5rem;
		font-weight: 800;
		min-width: 1.6em;
	}

	.eta {
		font-size: 0.8rem;
		font-weight: 600;
		opacity: 0.7;
	}

	.clear {
		display: flex;
		align-items: center;
		gap: 12px;
		color: var(--good);
	}

	.clear p {
		color: var(--mute);
	}

	.head {
		margin-bottom: 10px;
	}

	.bands {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.notebook {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.notebook p {
		font-size: 0.92rem;
	}

	.tally {
		min-width: 34px;
		padding: 2px 10px;
		border-radius: 999px;
		text-align: center;
		color: var(--bad);
		background: rgba(255, 107, 129, 0.14);
	}

	.tally.empty {
		color: var(--mute);
		background: var(--glass);
	}

	.learned.left {
		justify-content: flex-start;
	}

	.missed {
		display: flex;
		flex-direction: column;
		gap: 10px;
		border-color: rgba(255, 107, 129, 0.4);
	}

	.how p {
		margin-top: 8px;
		font-size: 0.92rem;
	}

	.run {
		height: 100dvh;
		max-width: 560px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		padding: max(14px, env(safe-area-inset-top)) 18px max(18px, env(safe-area-inset-bottom));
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
		box-shadow: 0 0 14px var(--accent);
		transition: width 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.combo {
		display: flex;
		align-items: center;
		gap: 4px;
		font-weight: 800;
		color: var(--dim);
		min-width: 44px;
		justify-content: flex-end;
		transition: color 0.2s ease;
	}

	.combo.hot {
		color: var(--gold);
		animation: pop 0.3s ease;
	}

	.stage {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding-top: 26px;
		text-align: center;
	}

	.tag {
		font-size: 0.8rem;
		font-weight: 800;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--accent);
	}

	.actions {
		margin-top: auto;
	}

	.prompt {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		margin: 10px 0 6px;
	}

	.target {
		font-size: clamp(2.2rem, 11vw, 3.2rem);
		font-weight: 800;
		letter-spacing: 0.01em;
	}

	.say,
	.listen {
		border-radius: 50%;
		display: grid;
		place-items: center;
		color: var(--accent);
		background: var(--accent-soft);
		flex: none;
	}

	.say {
		width: 46px;
		height: 46px;
	}

	.listen {
		width: 112px;
		height: 112px;
		margin: 10px auto;
		animation: glow 2s ease-in-out infinite;
	}

	.say:active,
	.listen:active {
		transform: scale(0.92);
	}

	.options {
		display: grid;
		gap: 10px;
	}

	.options.words .option {
		font-size: 1.15rem;
		font-weight: 800;
	}

	.target.small {
		font-size: 1.8rem;
	}

	.option {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 58px;
		padding: 10px 14px;
		border-radius: 16px;
		text-align: left;
		background: var(--glass);
		border: 1px solid var(--line);
		font-weight: 600;
		transition:
			transform 0.12s ease,
			background 0.2s ease,
			border-color 0.2s ease;
	}

	.option:hover:not(:disabled) {
		background: var(--glass-2);
		border-color: var(--accent);
	}

	.option:active:not(:disabled) {
		transform: scale(0.98);
	}

	.key {
		width: 26px;
		height: 26px;
		border-radius: 8px;
		display: grid;
		place-items: center;
		font-size: 0.8rem;
		background: rgba(255, 255, 255, 0.1);
		color: var(--mute);
		flex: none;
	}

	.option.good {
		border-color: var(--good);
		background: rgba(74, 222, 128, 0.16);
		animation: pop 0.3s ease;
	}

	.option.bad {
		border-color: var(--bad);
		background: rgba(255, 107, 129, 0.14);
		animation: shake 0.4s ease;
	}

	.gloss {
		font-size: 1.35rem;
		font-weight: 700;
		margin: 8px 0;
	}

	.sentence {
		font-size: 1.35rem;
		font-weight: 600;
		line-height: 1.5;
	}

	.gap {
		color: var(--accent);
		letter-spacing: 0.08em;
		margin: 0 2px;
	}

	.gap.filled {
		letter-spacing: 0;
		font-weight: 800;
	}

	.entry {
		display: flex;
		gap: 10px;
		margin-top: 6px;
	}

	.entry input {
		flex: 1;
		min-width: 0;
		height: 58px;
		padding: 0 18px;
		border-radius: 18px;
		border: 2px solid var(--line);
		background: rgba(0, 0, 0, 0.3);
		color: var(--ink);
		font: inherit;
		font-size: 1.35rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-align: center;
		outline: none;
		transition: border-color 0.2s ease;
	}

	.entry input::placeholder {
		color: var(--dim);
		font-size: 0.95rem;
		font-weight: 600;
		letter-spacing: 0;
	}

	.entry input:focus {
		border-color: var(--accent);
		box-shadow: 0 0 0 5px var(--accent-soft);
	}

	.entry.good input {
		border-color: var(--good);
		color: var(--good);
	}

	.entry.bad {
		animation: shake 0.4s ease;
	}

	.entry.bad input {
		border-color: var(--bad);
		color: var(--bad);
		text-decoration: line-through;
	}

	.entry .btn {
		width: 58px;
		min-height: 58px;
		padding: 0;
		border-radius: 18px;
	}

	.skip {
		align-self: center;
		padding: 8px 12px;
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.verdict {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		font-weight: 800;
		font-size: 1.1rem;
	}

	.verdict.good {
		color: var(--good);
		animation: pop 0.3s ease;
	}

	.verdict.bad {
		color: var(--bad);
	}

	.fix {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.done {
		text-align: center;
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding-top: 6vh;
	}

	.done h1 {
		font-size: 2.6rem;
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 10px;
	}

	.stats .count {
		flex-direction: column;
		align-items: center;
		gap: 2px;
		padding: 14px;
	}

	.xp {
		display: inline-flex;
		align-self: center;
		align-items: center;
		gap: 6px;
		padding: 8px 16px;
		border-radius: 999px;
		font-weight: 800;
		color: var(--gold);
		background: rgba(255, 200, 87, 0.12);
		animation: pop 0.5s ease 0.3s both;
	}

	.learned {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
	}
</style>
