<script lang="ts">
	import type { Snippet } from 'svelte';
	let {
		value,
		size = 84,
		stroke = 8,
		children
	}: { value: number; size?: number; stroke?: number; children?: Snippet } = $props();
	const radius = $derived((size - stroke) / 2);
	const length = $derived(2 * Math.PI * radius);
	const id = $props.id();
</script>

<div class="ring" style="width:{size}px;height:{size}px">
	<svg width={size} height={size} viewBox="0 0 {size} {size}" aria-hidden="true">
		<defs>
			<linearGradient id="ring-{id}" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="var(--accent)" />
				<stop offset="1" stop-color="var(--accent-2)" />
			</linearGradient>
		</defs>
		<circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,.1)" stroke-width={stroke} />
		<circle
			cx={size / 2}
			cy={size / 2}
			r={radius}
			fill="none"
			stroke="url(#ring-{id})"
			stroke-width={stroke}
			stroke-linecap="round"
			stroke-dasharray={length}
			stroke-dashoffset={length * (1 - Math.max(0, Math.min(1, value)))}
			transform="rotate(-90 {size / 2} {size / 2})"
		/>
	</svg>
	<div class="inside">{@render children?.()}</div>
</div>

<style>
	.ring {
		position: relative;
		flex: none;
	}
	circle {
		transition: stroke-dashoffset 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.inside {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		text-align: center;
		line-height: 1.1;
	}
</style>
