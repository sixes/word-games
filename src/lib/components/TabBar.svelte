<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/state.svelte.ts';
	import Icon from './Icon.svelte';

	const tabs = $derived([
		{ href: '/', icon: 'play', label: t('玩', 'Play') },
		{ href: '/learn', icon: 'book', label: t('学', 'Learn') },
		{ href: '/words', icon: 'grid', label: t('词库', 'Words') },
		{ href: '/me', icon: 'user', label: t('我', 'Me') }
	]);

	const active = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href) || (href === '/words' && page.url.pathname.startsWith('/word/'));
</script>

<nav aria-label="Main">
	{#each tabs as tab (tab.href)}
		<a href={tab.href} class:on={active(tab.href)} aria-current={active(tab.href) ? 'page' : undefined}>
			<Icon name={tab.icon} size={22} />
			<span>{tab.label}</span>
		</a>
	{/each}
</nav>

<style>
	nav {
		position: fixed;
		left: 50%;
		bottom: max(12px, env(safe-area-inset-bottom));
		transform: translateX(-50%);
		z-index: 20;
		display: flex;
		gap: 4px;
		padding: 6px;
		border-radius: 999px;
		background: rgba(14, 18, 48, 0.78);
		border: 1px solid var(--line);
		backdrop-filter: blur(18px);
		-webkit-backdrop-filter: blur(18px);
		box-shadow: 0 16px 40px -18px #000;
	}

	a {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 10px 16px;
		border-radius: 999px;
		color: var(--mute);
		font-weight: 700;
		font-size: 0.9rem;
		white-space: nowrap;
		transition:
			background 0.2s ease,
			color 0.2s ease;
	}

	a.on {
		color: #06101c;
		background: linear-gradient(120deg, var(--accent), var(--accent-2));
	}

	a:not(.on) span {
		display: none;
	}

	@media (min-width: 420px) {
		a:not(.on) span {
			display: inline;
		}
	}
</style>
