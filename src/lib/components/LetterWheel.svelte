<script lang="ts">
	import { sfx, buzz } from '#lib/audio.ts';
	import Icon from './Icon.svelte';

	export interface Tile {
		id: number;
		ch: string;
	}

	let {
		tiles,
		word = $bindable(''),
		disabled = false,
		onsubmit,
		onshuffle
	}: {
		tiles: Tile[];
		word?: string;
		disabled?: boolean;
		onsubmit: (word: string) => void;
		onshuffle: () => void;
	} = $props();

	const RING = 35;
	let surface: HTMLDivElement;
	let path = $state<number[]>([]);
	let pointer = $state<{ x: number; y: number } | null>(null);
	let dragging = $state(false);
	let dragged = false;

	const spots = $derived(
		tiles.map((tile, index) => {
			const angle = -Math.PI / 2 + (index * 2 * Math.PI) / tiles.length;
			return { tile, x: 50 + RING * Math.cos(angle), y: 50 + RING * Math.sin(angle) };
		})
	);
	const reach = $derived(tiles.length > 6 ? 11 : 13);
	const byId = $derived(new Map(spots.map((spot) => [spot.tile.id, spot])));
	const trail = $derived(
		[...path.map((id) => byId.get(id)).filter((spot) => !!spot), ...(pointer ? [pointer] : [])]
			.map((p) => p.x + ',' + p.y)
			.join(' ')
	);

	$effect(() => {
		word = path.map((id) => byId.get(id)?.tile.ch ?? '').join('');
	});

	function locate(event: PointerEvent) {
		const rect = surface.getBoundingClientRect();
		return {
			x: ((event.clientX - rect.left) / rect.width) * 100,
			y: ((event.clientY - rect.top) / rect.height) * 100
		};
	}

	function hit(point: { x: number; y: number }) {
		return spots.find((spot) => Math.hypot(spot.x - point.x, spot.y - point.y) < reach)?.tile.id;
	}

	function add(id: number) {
		path.push(id);
		sfx.pick(path.length - 1);
		buzz(8);
	}

	function back() {
		path.pop();
		sfx.unpick();
	}

	function clear() {
		path = [];
		pointer = null;
	}

	function submit() {
		const answer = word;
		clear();
		if (answer.length >= 2) onsubmit(answer);
	}

	function down(event: PointerEvent) {
		if (disabled) return;
		const point = locate(event);
		const id = hit(point);
		if (id === undefined) return;
		event.preventDefault();
		surface.setPointerCapture(event.pointerId);
		dragging = true;
		dragged = false;
		if (path.at(-1) === id) back();
		else if (!path.includes(id)) add(id);
		pointer = point;
	}

	function move(event: PointerEvent) {
		if (!dragging) return;
		const point = locate(event);
		pointer = point;
		const id = hit(point);
		if (id === undefined) return;
		if (!path.includes(id)) {
			add(id);
			dragged = true;
		} else if (path.length >= 2 && path.at(-2) === id) {
			back();
		}
	}

	function up() {
		if (!dragging) return;
		dragging = false;
		pointer = null;
		// A swipe submits on release; single taps build the word until the centre button is pressed.
		if (dragged && path.length >= 2) submit();
	}

	function key(event: KeyboardEvent) {
		if (disabled || event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target as HTMLElement | null;
		if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
		if (event.key === 'Enter') {
			if (path.length) {
				event.preventDefault();
				submit();
			}
		} else if (event.key === 'Backspace') {
			if (path.length) back();
		} else if (event.key === 'Escape') {
			clear();
		} else if (event.key === ' ') {
			event.preventDefault();
			shuffle();
		} else if (/^[a-zA-Z]$/.test(event.key)) {
			const ch = event.key.toLowerCase();
			const free = spots.find((spot) => spot.tile.ch === ch && !path.includes(spot.tile.id));
			if (free) add(free.tile.id);
		}
	}

	function shuffle() {
		clear();
		sfx.tap();
		onshuffle();
	}
</script>

<svelte:window onkeydown={key} />

<div
	class="wheel"
	class:disabled
	bind:this={surface}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	role="group"
	aria-label="Letter wheel"
>
	<svg viewBox="0 0 100 100" aria-hidden="true">
		<defs>
			<linearGradient id="trail" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="var(--accent)" />
				<stop offset="1" stop-color="var(--accent-2)" />
			</linearGradient>
		</defs>
		<circle cx="50" cy="50" r="48.5" class="disc" />
		<circle cx="50" cy="50" r={RING} class="orbit" />
		{#if trail}
			<polyline points={trail} class="trail glow" />
			<polyline points={trail} class="trail" />
		{/if}
	</svg>

	{#each spots as spot (spot.tile.id)}
		{@const order = path.indexOf(spot.tile.id)}
		<div
			class="letter"
			class:picked={order >= 0}
			class:small={tiles.length > 6}
			style="left:{spot.x}%;top:{spot.y}%"
		>
			{spot.tile.ch}
		</div>
	{/each}

	{#if path.length >= 2 && !dragging}
		<button class="hub go" onclick={submit} aria-label="Submit word"><Icon name="check" size={26} /></button>
	{:else}
		<button class="hub" onclick={shuffle} {disabled} aria-label="Shuffle letters">
			<Icon name="shuffle" size={22} />
		</button>
	{/if}
</div>

<style>
	.wheel {
		position: relative;
		width: min(74vw, 300px, 38dvh);
		aspect-ratio: 1;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}

	.wheel.disabled {
		opacity: 0.5;
		pointer-events: none;
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.disc {
		fill: rgba(255, 255, 255, 0.05);
		stroke: rgba(255, 255, 255, 0.14);
		stroke-width: 0.6;
	}

	.orbit {
		fill: none;
		stroke: rgba(255, 255, 255, 0.07);
		stroke-width: 0.5;
		stroke-dasharray: 1 2.5;
	}

	.trail {
		fill: none;
		stroke: url(#trail);
		stroke-width: 4.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.trail.glow {
		stroke-width: 9;
		opacity: 0.35;
		filter: blur(2px);
	}

	.letter {
		position: absolute;
		width: 23%;
		aspect-ratio: 1;
		margin: -11.5% 0 0 -11.5%;
		display: grid;
		place-items: center;
		border-radius: 50%;
		font-size: clamp(1.500rem, 7.500vw, 2.100rem);
		font-weight: 800;
		text-transform: uppercase;
		color: var(--ink);
		background: radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.05));
		border: 1px solid rgba(255, 255, 255, 0.2);
		pointer-events: none;
		transition:
			left 0.45s cubic-bezier(0.3, 1.3, 0.5, 1),
			top 0.45s cubic-bezier(0.3, 1.3, 0.5, 1),
			transform 0.15s ease,
			background 0.15s ease,
			color 0.15s ease;
	}

	.letter.small {
		width: 20%;
		margin: -10% 0 0 -10%;
		font-size: clamp(1.300rem, 6.500vw, 1.800rem);
	}

	.letter.picked {
		color: #06101c;
		background: linear-gradient(135deg, var(--accent), var(--accent-2));
		border-color: transparent;
		transform: scale(1.14);
		box-shadow: 0 0 26px -2px var(--accent);
	}

	.hub {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 22%;
		aspect-ratio: 1;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		display: grid;
		place-items: center;
		color: var(--mute);
		background: rgba(255, 255, 255, 0.06);
		border: 1px solid var(--line);
		transition: transform 0.15s ease;
	}

	.hub:active {
		transform: translate(-50%, -50%) scale(0.9) rotate(40deg);
	}

	.hub.go:active {
		transform: scale(0.9);
	}

	.hub.go {
		color: #06101c;
		border: 0;
		background: linear-gradient(135deg, var(--accent), var(--accent-2));
		animation: pop 0.25s ease;
		transform-origin: center;
		translate: -50% -50%;
		transform: none;
	}
</style>
