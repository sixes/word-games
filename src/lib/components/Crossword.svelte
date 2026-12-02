<script lang="ts">
	import type { Puzzle } from '#lib/types.ts';

	let {
		puzzle,
		revealed,
		hinted = new Set<string>(),
		blank = false
	}: {
		puzzle: Puzzle;
		/** Cell key to the delay (ms) of its reveal animation. */
		revealed: Record<string, number>;
		hinted?: Set<string>;
		blank?: boolean;
	} = $props();

	const shape = $derived.by(() => {
		const cells = new Map<string, string>();
		let rows = 0;
		let cols = 0;
		for (const [word, r, c, d] of puzzle.g) {
			for (let i = 0; i < word.length; i++) {
				const rr = d ? r + i : r;
				const cc = d ? c : c + i;
				cells.set(rr + ',' + cc, word[i]);
				rows = Math.max(rows, rr + 1);
				cols = Math.max(cols, cc + 1);
			}
		}
		return { cells, rows, cols };
	});
</script>

<div class="frame">
	<div class="board" style="--rows:{shape.rows};--cols:{shape.cols}">
		{#each [...shape.cells] as [key, ch] (key)}
			{@const [r, c] = key.split(',').map(Number)}
			{@const open = key in revealed}
			<div
				class="cell"
				class:open
				class:hint={hinted.has(key)}
				style="grid-row:{r + 1};grid-column:{c + 1};--delay:{revealed[key] ?? 0}ms"
			>
				{#if open && !blank}<span>{ch}</span>{/if}
			</div>
		{/each}
	</div>
</div>

<style>
	.frame {
		container-type: size;
		width: 100%;
		height: 100%;
		display: grid;
		place-items: center;
	}

	.board {
		--gap: 5px;
		--cell: min(
			50px,
			calc((100cqw - (var(--cols) - 1) * var(--gap)) / var(--cols)),
			calc((100cqh - (var(--rows) - 1) * var(--gap)) / var(--rows))
		);
		display: grid;
		grid-template-columns: repeat(var(--cols), var(--cell));
		grid-template-rows: repeat(var(--rows), var(--cell));
		gap: var(--gap);
	}

	.cell {
		border-radius: 22%;
		background: rgba(255, 255, 255, 0.07);
		border: 1px solid rgba(255, 255, 255, 0.13);
		display: grid;
		place-items: center;
		font-weight: 800;
		font-size: calc(var(--cell) * 0.56);
		text-transform: uppercase;
		color: #06101c;
		box-shadow: inset 0 -3px 8px rgba(0, 0, 0, 0.2);
	}

	.cell.open {
		background: linear-gradient(140deg, var(--accent), var(--accent-2));
		border-color: transparent;
		box-shadow:
			0 6px 18px -8px var(--accent),
			inset 0 1px 0 rgba(255, 255, 255, 0.55);
		animation: flip 0.5s cubic-bezier(0.3, 1.4, 0.5, 1) both;
		animation-delay: var(--delay);
	}

	.cell.open.hint {
		background: linear-gradient(140deg, #ffd978, var(--gold));
	}

	.cell span {
		animation: pop 0.3s ease both;
		animation-delay: calc(var(--delay) + 0.12s);
	}

	@keyframes flip {
		0% {
			transform: rotateX(90deg) scale(0.8);
			background: rgba(255, 255, 255, 0.07);
		}
		60% {
			transform: rotateX(-12deg) scale(1.12);
		}
		100% {
			transform: none;
		}
	}
</style>
