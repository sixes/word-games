<script lang="ts">
	import { buzz, sfx } from '#lib/audio.ts';
	import { shortGloss } from '#lib/data.ts';
	import type { Word } from '#lib/types.ts';

	let { words, ondone }: { words: Word[]; ondone: (missed: string[]) => void } = $props();

	function shuffled(items: Word[]): Word[] {
		const copy = items.slice();
		for (let i = copy.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[copy[i], copy[j]] = [copy[j], copy[i]];
		}
		return copy;
	}

	const left = $derived(shuffled(words));
	const right = $derived(shuffled(words));
	const missed = new Set<string>();
	let en = $state<string | null>(null);
	let zh = $state<string | null>(null);
	let paired = $state<string[]>([]);
	let wrong = $state(false);

	function pick(side: 'en' | 'zh', w: string) {
		if (wrong || paired.includes(w)) return;
		if (side === 'en') en = en === w ? null : w;
		else zh = zh === w ? null : w;
		if (en === null || zh === null) return sfx.tap();
		if (en === zh) {
			paired.push(en);
			en = zh = null;
			sfx.right();
			if (paired.length === words.length) ondone([...missed]);
			return;
		}
		missed.add(en);
		missed.add(zh);
		wrong = true;
		sfx.wrong();
		buzz(40);
		setTimeout(() => {
			en = zh = null;
			wrong = false;
		}, 550);
	}
</script>

<div class="match" data-testid="match">
	<div class="col">
		{#each left as word (word.w)}
			<button
				class="cell en"
				class:on={en === word.w}
				class:bad={wrong && en === word.w}
				class:done={paired.includes(word.w)}
				disabled={paired.includes(word.w)}
				onclick={() => pick('en', word.w)}
				data-testid="match-en"
				data-w={word.w}
			>
				{word.w}
			</button>
		{/each}
	</div>
	<div class="col">
		{#each right as word (word.w)}
			<button
				class="cell"
				class:on={zh === word.w}
				class:bad={wrong && zh === word.w}
				class:done={paired.includes(word.w)}
				disabled={paired.includes(word.w)}
				onclick={() => pick('zh', word.w)}
				data-testid="match-zh"
				data-w={word.w}
			>
				{shortGloss(word.zh)}
			</button>
		{/each}
	</div>
</div>

<style>
	.match {
		display: grid;
		grid-template-columns: 1fr 1.25fr;
		gap: 10px;
	}

	.col {
		display: grid;
		gap: 10px;
		grid-auto-rows: 1fr;
	}

	.cell {
		min-height: 56px;
		padding: 8px 10px;
		border-radius: 16px;
		background: var(--glass);
		border: 1px solid var(--line);
		font-weight: 600;
		font-size: 0.92rem;
		line-height: 1.25;
		overflow: hidden;
		transition:
			transform 0.12s ease,
			background 0.2s ease,
			border-color 0.2s ease,
			opacity 0.3s ease;
	}

	.cell.en {
		font-size: 1.1rem;
		font-weight: 800;
	}

	.cell:active:not(:disabled) {
		transform: scale(0.97);
	}

	.cell.on {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	.cell.bad {
		border-color: var(--bad);
		background: rgba(255, 107, 129, 0.14);
		animation: shake 0.4s ease;
	}

	.cell.done {
		border-color: var(--good);
		background: rgba(74, 222, 128, 0.12);
		opacity: 0.45;
	}
</style>
