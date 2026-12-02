import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({ fallback: '404.html' }),
			prerender: { concurrency: 8 }
		})
	],
	server: { host: '127.0.0.1', port: 5183 },
	preview: { host: '107.173.148.107', port: 5184 },
	test: { include: ['tests/**/*.test.ts'] }
});
