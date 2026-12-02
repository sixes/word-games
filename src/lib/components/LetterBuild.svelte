<script lang="ts">
	import { sfx } from '#lib/audio.ts';

	let {
		word,
		verdict = null,
		ondone
	}: {
		word: string;
		verdict?: 'good' | 'bad' | null;
		ondone: (answer: string) => void;
	} = $props();

	function scramble(): { id: number; ch: string }[] {
		const letters = Array.from(word, (ch, id) => ({ id, ch }));
		for (let attempt = 0; attempt < 8; attempt++) {
			for (let i = letters.length - 1; i > 0; i--) {
				const j = Math.floor(Math.random() * (i + 1));
				[letters[i], letters[j]] = [letters[j], letters[i]];
			}
			if (letters.map((tile) => tile.ch).join('') !== word) break;
		}
		return letters;
	}

	const tiles = scramble();
	let placed = $state<number[]>([]);

	const locked = $derived(verdict !== null);

	function put(id: number) {
		if (locked || placed.includes(id)) return;
		placed.push(id);
		sfx.tap();
		if (placed.length === tiles.length) ondone(placed.map((at) => word[at]).join(''));
	}

	function take(index: number) {
		if (locked) return;
		placed.splice(index, 1);
	}

	function keys(event: KeyboardEvent) {
		if (locked || event.metaKey || event.ctrlKey || event.altKey) return;
		if (event.key === 'Backspace') return take(placed.length - 1);
		const tile = tiles.find((item) => item.ch === event.key.toLowerCase() && !placed.includes(item.id));
		if (tile) put(tile.id);
	}
</script>

<svelte:window onkeydown={keys} />

<div class="build" class:good={verdict === 'good'} class:bad={verdict === 'bad'} data-testid="build" data-target={word}>
	<div class="slots">
		{#each tiles as _, index (index)}
			{@const id = placed[index]}
			<button class="slot" class:filled={id !== undefined} disabled={locked || id === undefined} onclick={() => take(index)}>
				{id === undefined ? '' : word[id]}
			</button>
		{/each}
	</div>
	<div class="tray">
		{#each tiles as tile (tile.id)}
			<button class="tile" disabled={locked || placed.includes(tile.id)} onclick={() => put(tile.id)} data-testid="tile" data-ch={tile.ch}>
				{tile.ch}
			</button>
		{/each}
	</div>
</div>

<style>
	.build {
		display: flex;
		flex-direction: column;
		gap: 22px;
		align-items: center;
	}

	.slots,
	.tray {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 6px;
	}

	.slot,
	.tile {
		width: 42px;
		height: 50px;
		border-radius: 12px;
		font-size: 1.4rem;
		font-weight: 800;
		display: grid;
		place-items: center;
	}

	.slot {
		border-bottom: 3px solid var(--line);
		border-radius: 8px 8px 0 0;
		color: var(--ink);
	}

	.slot.filled {
		border-color: var(--accent);
		animation: pop 0.2s ease;
	}

	.tile {
		background: var(--glass-2);
		border: 1px solid var(--line);
		box-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);
		transition:
			transform 0.1s ease,
			opacity 0.15s ease;
	}

	.tile:active:not(:disabled) {
		transform: translateY(3px);
		box-shadow: none;
	}

	.tile:disabled {
		opacity: 0.18;
	}

	.good .slot {
		border-color: var(--good);
		color: var(--good);
	}

	.bad .slots {
		animation: shake 0.4s ease;
	}

	.bad .slot {
		border-color: var(--bad);
		color: var(--bad);
	}
</style>
