<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import WaveBackground from '#lib/components/WaveBackground.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import { app, init, saveProfile } from '#lib/state.svelte.ts';
	import { chrome } from '#lib/chrome.svelte.ts';

	let { children } = $props();

	onMount(() => {
		void init();
	});

	// First visit: measure the player's level before anything else. Word and about pages stay direct landings.
	$effect(() => {
		const { pathname, search } = page.url;
		if (!app.ready || app.profile.onboarded || /^\/(test|word|about)(\/|$)/.test(pathname)) return;
		void goto('/test/?next=' + encodeURIComponent(pathname + search), { replaceState: true });
	});

	$effect(() => {
		JSON.stringify(app.profile);
		if (app.ready) saveProfile();
	});

	$effect(() => {
		document.documentElement.lang = app.profile.lang === 'zh' ? 'zh-CN' : 'en';
	});
</script>

<WaveBackground />
<div class="shell" class:immersive={chrome.immersive}>
	{@render children()}
</div>
{#if !chrome.immersive}
	<TabBar />
{/if}

<style>
	.shell {
		max-width: 560px;
		margin: 0 auto;
		min-height: 100dvh;
		padding: max(18px, env(safe-area-inset-top)) 18px 110px;
	}

	.shell.immersive {
		padding: 0;
		height: 100dvh;
		overflow: hidden;
	}
</style>
