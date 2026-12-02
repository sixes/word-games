<script lang="ts">
	import { onMount } from 'svelte';

	let canvas: HTMLCanvasElement;

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const ratio = Math.min(devicePixelRatio || 1, 2);
		const width = (canvas.width = innerWidth * ratio);
		const height = (canvas.height = innerHeight * ratio);
		const colors = ['#35e0d0', '#7c6cff', '#ff5fa8', '#ffc857', '#4ade80', '#ffffff'];
		const bits = Array.from({ length: 150 }, (_, i) => {
			const side = i % 2 ? 1 : -1;
			const angle = -Math.PI / 2 + side * (0.15 + Math.random() * 0.75);
			const speed = (9 + Math.random() * 13) * ratio;
			return {
				x: width / 2 + side * width * 0.32,
				y: height * 0.92,
				vx: Math.cos(angle) * speed * -side,
				vy: Math.sin(angle) * speed,
				size: (5 + Math.random() * 7) * ratio,
				spin: Math.random() * 6,
				turn: (Math.random() - 0.5) * 0.4,
				color: colors[i % colors.length]
			};
		});
		let frame = 0;
		let ticks = 0;
		const step = () => {
			ticks++;
			context.clearRect(0, 0, width, height);
			for (const bit of bits) {
				bit.vy += 0.28 * ratio;
				bit.vx *= 0.99;
				bit.x += bit.vx;
				bit.y += bit.vy;
				bit.spin += bit.turn;
				context.save();
				context.translate(bit.x, bit.y);
				context.rotate(bit.spin);
				context.globalAlpha = Math.max(0, 1 - ticks / 190);
				context.fillStyle = bit.color;
				context.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2);
				context.restore();
			}
			if (ticks < 190) frame = requestAnimationFrame(step);
			else context.clearRect(0, 0, width, height);
		};
		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
	canvas {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		z-index: 60;
	}
</style>
