<script lang="ts">
	const PATHS: Record<string, string> = {
		back: 'M15 5l-7 7 7 7',
		close: 'M6 6l12 12M18 6L6 18',
		check: 'M5 12.5l4.5 4.5L19 7.5',
		shuffle: 'M3 7h3.5c2.5 0 4 1.5 5.5 5s3 5 5.5 5H21M17.5 4.500L21 7l-3.5 2.500M3 17h3.500c1.2 0 2.2-.4 3-1.200M17.5 14.500L21 17l-3.5 2.500M14.5 8.200C15.3 7.4 16.3 7 17.5 7H21',
		bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.900c.6.5 1 1.2 1 2.100h5c0-.9.4-1.6 1-2.100A6 6 0 0012 3z',
		flame: 'M12 3c.5 3-2 4.5-3.5 6.500A6.5 6.5 0 1018.5 14c0-2-1-3.5-2-4.5-.3 1.5-1 2.5-2 3 .5-3.5-.5-7-2.5-9.500z',
		spark: 'M12 3l2.2 6.200L20.5 11.500l-6.3 2.200L12 20l-2.2-6.300L3.5 11.500l6.3-2.300z',
		speaker: 'M4 9.500v5h3.500L12 18.500v-13L7.5 9.500zM15.5 9a4 4 0 010 6M18 6.500a7.5 7.5 0 010 11',
		share: 'M12 15V4M8 7.500L12 3.500l4 4M5 12v7.500h14V12',
		play: 'M7 4.500v15l12-7.500z',
		book: 'M4 5.500C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5zM12 6v13',
		grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
		user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.500c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
		next: 'M9 5l7 7-7 7',
		clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.500V12l3 2',
		snow: 'M12 3v18M4.2 7.500l15.6 9M19.8 7.500l-15.6 9',
		star: 'M12 3.500l2.6 5.4 5.9.8-4.3 4.1 1 5.900L12 16.9 6.8 19.700l1-5.900L3.5 9.700l5.9-.8z',
		gift: 'M4 11h16v9.500H4zM3 7.500h18V11H3zM12 7.500v13M12 7.500C10 7.5 8 6.5 8 5s2-2 4 2.500c2-4.5 4-4 4-2.500s-2 2.5-4 2.500z'
	};
	let { name, size = 20, fill = false }: { name: string; size?: number; fill?: boolean } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill={fill ? 'currentColor' : 'none'}
	stroke="currentColor"
	stroke-width={fill ? 0 : 2}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={PATHS[name] ?? ''} />
</svg>

<style>
	svg {
		flex: none;
		display: block;
	}
</style>
