<script lang="ts">
	import { onMount } from 'svelte';
	import { fx } from '#lib/fx.ts';

	let canvas: HTMLCanvasElement;

	onMount(() => {
		const context = canvas.getContext('2d');
		if (!context) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let frame = 0;
		let width = 0;
		let height = 0;
		let hue = fx.hue;

		const resize = () => {
			const ratio = Math.min(devicePixelRatio || 1, 2);
			width = innerWidth;
			height = innerHeight;
			canvas.width = width * ratio;
			canvas.height = height * ratio;
			context.setTransform(ratio, 0, 0, ratio, 0, 0);
		};

		const draw = (time: number) => {
			const t = time / 1000;
			hue += (fx.hue - hue) * 0.04;
			fx.energy *= 0.965;
			context.clearRect(0, 0, width, height);
			for (let line = 0; line < 5; line++) {
				const base = height * (0.2 + line * 0.16);
				const amp = (16 + line * 7) * (1 + fx.energy * 1.4);
				const speed = 0.22 + line * 0.07;
				const freq = (1.6 + line * 0.45) * (1 + fx.energy * 0.15);
				const gradient = context.createLinearGradient(0, 0, width, 0);
				gradient.addColorStop(0, `hsla(${hue + line * 14}, 90%, 62%, 0)`);
				gradient.addColorStop(0.5, `hsla(${hue + line * 14 + 30}, 90%, 66%, ${0.36 + fx.energy * 0.14})`);
				gradient.addColorStop(1, `hsla(${hue + line * 14 + 80}, 90%, 68%, 0)`);
				context.strokeStyle = gradient;
				context.lineWidth = 2 + fx.energy;
				context.beginPath();
				for (let x = 0; x <= width; x += 8) {
					const p = x / width;
					const y =
						base +
						Math.sin(p * Math.PI * 2 * freq + t * speed * 2 + line) * amp * Math.sin(p * Math.PI) +
						Math.sin(p * 9 + t * speed * 3) * 4;
					if (x === 0) context.moveTo(x, y);
					else context.lineTo(x, y);
				}
				context.stroke();
			}
			if (!still) frame = requestAnimationFrame(draw);
		};

		resize();
		addEventListener('resize', resize);
		frame = requestAnimationFrame(draw);
		return () => {
			cancelAnimationFrame(frame);
			removeEventListener('resize', resize);
		};
	});
</script>

<div class="sky" aria-hidden="true">
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.sky {
		position: fixed;
		inset: 0;
		z-index: -1;
		background:
			radial-gradient(90vmax 60vmax at 12% -10%, hsl(var(--hue) 80% 45% / 0.44), transparent 60%),
			radial-gradient(80vmax 60vmax at 100% 110%, hsl(calc(var(--hue) + 80) 85% 50% / 0.4), transparent 60%),
			linear-gradient(180deg, var(--bg1), var(--bg0));
		transition: background 0.8s ease;
	}

	canvas {
		width: 100%;
		height: 100%;
		display: block;
	}
</style>
