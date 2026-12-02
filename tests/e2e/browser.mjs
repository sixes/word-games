import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** Uses whichever Chromium build Playwright already has cached, newest first. */
export function findChromium() {
	if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
	const cache = join(homedir(), '.cache', 'ms-playwright');
	const builds = readdirSync(cache)
		.filter((name) => name.startsWith('chromium_headless_shell-'))
		.sort()
		.reverse();
	for (const build of builds) {
		for (const folder of readdirSync(join(cache, build))) {
			const binary = join(cache, build, folder, 'chrome-headless-shell');
			if (existsSync(binary)) return binary;
		}
	}
	throw new Error('No cached Chromium found; set CHROMIUM_PATH');
}

export const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5183';
export const MOBILE = { width: 390, height: 844 };
export const DESKTOP = { width: 1366, height: 800 };

export async function launch() {
	return chromium.launch({ executablePath: findChromium() });
}

/** A fresh browser profile gets the welcome and the level test first; pass both and wait to land on the page asked for. */
export async function open(page, path) {
	await page.goto(BASE + path);
	await page.click('[data-testid=welcome-next]:not([disabled])');
	const skip = await page.waitForSelector('[data-testid=skip-test]');
	await skip.click();
	await page.waitForURL((url) => !url.pathname.startsWith('/test'));
}
