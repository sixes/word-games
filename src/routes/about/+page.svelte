<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { t } from '#lib/state.svelte.ts';
</script>

<svelte:head>
	<title>{t('关于与授权', 'About and licences')} · Wordwave 词浪</title>
</svelte:head>

<header class="rise">
	<a class="btn" href="/me/"><Icon name="back" size={18} /> {t('返回', 'Back')}</a>
	<h1>{t('关于 Wordwave 词浪', 'About Wordwave')}</h1>
</header>

<section class="card rise">
	<p>
		{t(
			'Wordwave 只用真正高频的英语单词出题：先玩字母连线填字，再用间隔复习把遇到的词记牢。词表按词频分段，越靠后的频段越少见。',
			'Wordwave builds every puzzle from genuinely high-frequency English words: play the letter-wheel crossword, then lock the words in with spaced review. Lists are split into frequency bands, and later bands hold rarer words.'
		)}
	</p>
</section>

<section class="card rise">
	<h2>{t('词表', 'Word lists')}</h2>
	<p>
		New General Service List (NGSL) 1.2, NGSL-Spoken 1.2, New Academic Word List (NAWL) 1.2, TOEIC Service List (TSL)
		1.2, Business Service List (BSL) 1.2 — Browne, C., Culligan, B. &amp; Phillips, J.
		<a href="https://www.newgeneralservicelist.com" rel="noopener" target="_blank">newgeneralservicelist.com</a>.
		{t('以', 'Licensed under')}
		<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener" target="_blank">CC BY-SA 4.0</a>
		{t('授权。', '.')}
	</p>
	<p class="muted">
		{t(
			'本站对词表做了改动：统一小写、按词频分段、合并中文释义和例句、筛选可用于填字的单词。由这些词表衍生的词汇数据（/data/ 下的 JSON 文件）同样以 CC BY-SA 4.0 授权共享。',
			'Changes made here: lemmas lower-cased, split into frequency bands, merged with Chinese glosses and example sentences, and filtered for puzzle use. The word data derived from these lists (the JSON files under /data/) is shared under CC BY-SA 4.0 as well.'
		)}
	</p>
</section>

<section class="card rise">
	<h2>{t('中文释义与音标', 'Chinese glosses and phonetics')}</h2>
	<p>
		ECDICT — <a href="https://github.com/skywind3000/ECDICT" rel="noopener" target="_blank">github.com/skywind3000/ECDICT</a>,
		MIT License, Copyright (c) Linwei.
		{t('释义经过缩短。', 'Glosses have been shortened.')}
	</p>
</section>

<section class="card rise">
	<h2>{t('例句', 'Example sentences')}</h2>
	<p>
		<a href="https://tatoeba.org" rel="noopener" target="_blank">Tatoeba</a>
		{t('的英中对照句，以', 'English–Mandarin sentence pairs, licensed under')}
		<a href="https://creativecommons.org/licenses/by/2.0/fr/" rel="noopener" target="_blank">CC BY 2.0 FR</a>
		{t('授权；繁体句子已转换为简体。', '; traditional-script sentences were converted to simplified.')}
	</p>
</section>

<section class="card rise">
	<h2>{t('隐私', 'Privacy')}</h2>
	<p>
		{t(
			'目前所有进度只保存在你的浏览器里，不上传，不需要注册，没有广告和统计脚本。',
			'For now all progress stays in your browser. Nothing is uploaded, there is no sign-up, and there are no ads or tracking scripts.'
		)}
	</p>
</section>

<style>
	header {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
		margin-bottom: 14px;
	}

	h1 {
		font-size: 1.7rem;
		font-weight: 800;
	}

	h2 {
		font-size: 1.05rem;
		font-weight: 800;
		margin-bottom: 8px;
	}

	section {
		margin-bottom: 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	p {
		font-size: 0.95rem;
	}

	a:not(.btn) {
		color: var(--accent);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.btn {
		min-height: 40px;
		font-size: 0.9rem;
		padding: 0 14px;
	}
</style>
