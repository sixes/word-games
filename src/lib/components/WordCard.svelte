<script lang="ts">
	import { canSpeak, speak } from '#lib/audio.ts';
	import type { ListMeta, Word } from '#lib/types.ts';
	import { bandRange } from '#lib/data.ts';
	import { t } from '#lib/state.svelte.ts';
	import Icon from './Icon.svelte';

	let { word, list, compact = false }: { word: Word; list?: ListMeta; compact?: boolean } = $props();

	const parts = $derived.by(() => {
		if (!word.ex) return null;
		const [en, zh, start, length] = word.ex;
		return { before: en.slice(0, start), hit: en.slice(start, start + length), after: en.slice(start + length), zh };
	});
</script>

<article class="word card" class:compact>
	<header class="spread">
		<div>
			<h3>{word.w}</h3>
			{#if word.ipa}<span class="ipa">/{word.ipa}/</span>{/if}
		</div>
		{#if canSpeak()}
			<button class="say" onclick={() => speak(word.w)} aria-label={t('朗读', 'Listen')}>
				<Icon name="speaker" size={22} />
			</button>
		{/if}
	</header>
	<p class="zh-gloss">{word.zh || t('暂无释义', 'No gloss yet')}</p>
	{#if parts}
		<div class="example">
			<p>{parts.before}<mark>{parts.hit}</mark>{parts.after}</p>
			<p class="muted">{parts.zh}</p>
		</div>
	{/if}
	{#if list}
		<footer class="row tiny muted">
			<span class="chip">{list.name} #{word.r}</span>
			<span class="chip">{t('频段', 'Band')} {word.b} · {bandRange(list, word.b)}</span>
		</footer>
	{/if}
</article>

<style>
	.word {
		display: flex;
		flex-direction: column;
		gap: 10px;
		text-align: left;
	}

	h3 {
		font-size: 1.900rem;
		font-weight: 800;
		letter-spacing: 0.01em;
		line-height: 1.1;
	}

	.compact h3 {
		font-size: 1.500rem;
	}

	.ipa {
		color: var(--mute);
		font-size: 0.9rem;
		font-family: 'Lucida Sans Unicode', 'Segoe UI', system-ui, sans-serif;
	}

	.say {
		width: 46px;
		height: 46px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		color: var(--accent);
		background: var(--accent-soft);
		flex: none;
	}

	.say:active {
		transform: scale(0.9);
	}

	.example {
		border-left: 3px solid var(--accent);
		padding-left: 12px;
		font-size: 0.95rem;
	}

	mark {
		background: none;
		color: var(--accent);
		font-weight: 800;
	}

	footer {
		flex-wrap: wrap;
	}
</style>
