// After one online visit the service worker must serve the game with the network cut.
import assert from 'node:assert/strict';
import { BASE, MOBILE, launch, open } from './browser.mjs';

const browser = await launch();
const context = await browser.newContext({ viewport: MOBILE });
const page = await context.newPage();
await open(page, '/');
await page.waitForSelector('.daily .btn');
await page.evaluate(() =>
	Promise.race([
		navigator.serviceWorker.ready,
		new Promise((_, reject) => setTimeout(() => reject(new Error('service worker never became ready')), 20000))
	])
);
await page.reload();
await page.waitForSelector('.daily .btn');
await page.goto(BASE + '/play/');
await page.waitForSelector('.wheel .letter');
await page.goto(BASE + '/');
await page.waitForSelector('.daily .btn');
await context.setOffline(true);
await page.reload();
await page.waitForSelector('.daily .btn');
await page.click('.daily a[href="/play/"]');
await page.waitForSelector('.wheel .letter');
assert.ok((await page.$$('.wheel .letter')).length >= 5);
await browser.close();
console.log('offline ok');
