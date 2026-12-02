// Plays the daily puzzle end to end: one word by swiping, the rest from the keyboard.
import assert from 'node:assert/strict';
import { BASE, DESKTOP, MOBILE, launch, open } from './browser.mjs';

const browser = await launch();
const errors = [];
for (const [name, viewport] of [['mobile', MOBILE], ['desktop', DESKTOP]]) {
	const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: name === 'mobile' });
	const page = await context.newPage();
	page.on('pageerror', (error) => errors.push(name + ': ' + error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(name + ': ' + message.text()));

	await open(page, '/');
	await page.waitForSelector('[data-testid=library-ngsl].on');
	assert.equal(await page.locator('a[href*="practice"]').count(), 0, 'free practice is gone');
	// The daily challenge comes from the library the player picks.
	const pick = name === 'mobile' ? 'tsl' : 'ngsl';
	await page.click(`[data-testid=library-${pick}]`);
	await page.waitForSelector(`[data-testid=library-${pick}].on`);
	await page.waitForTimeout(900);
	await page.screenshot({ path: `shots/${name}-home.png` });

	await page.click('.daily a[href="/play/"]');
	await page.waitForSelector('.wheel .letter');
	await page.waitForTimeout(600);
	await page.screenshot({ path: `shots/${name}-play-start.png` });

	const day = Math.floor((Date.now() + 8 * 3600_000) / 86_400_000);
	const file = await (await page.request.get(BASE + `/data/puzzles-${pick}.json`)).json();
	const puzzle = file.puzzles[file.daily[day % file.daily.length]];
	const words = puzzle.g.map((p) => p[0]).sort((a, b) => a.length - b.length);

	// Swipe the first word across the wheel.
	const first = words[0];
	const used = new Set();
	const points = [];
	const letters = await page.$$('.wheel .letter');
	for (const ch of first) {
		for (let i = 0; i < letters.length; i++) {
			if (used.has(i)) continue;
			if ((await letters[i].innerText()).trim().toLowerCase() === ch) {
				used.add(i);
				const box = await letters[i].boundingBox();
				points.push([box.x + box.width / 2, box.y + box.height / 2]);
				break;
			}
		}
	}
	await page.mouse.move(...points[0]);
	await page.mouse.down();
	for (const point of points.slice(1)) await page.mouse.move(...point, { steps: 6 });
	await page.screenshot({ path: `shots/${name}-play-swipe.png` });
	await page.mouse.up();
	await page.waitForTimeout(700);
	assert.equal(await page.locator('.dots i.on').count() >= 1, true, 'swiped word should be found');

	// A word that is not in the lists is rejected.
	await page.keyboard.type(puzzle.root.slice(0, 3).split('').reverse().join('') === first ? 'zz' : puzzle.root.slice(-2));
	await page.keyboard.press('Enter');
	await page.waitForTimeout(200);

	if (puzzle.x.length) {
		await page.keyboard.type(puzzle.x[0]);
		await page.keyboard.press('Enter');
		await page.waitForTimeout(300);
	}
	await page.locator('.side.hint').click();
	await page.waitForTimeout(500);
	await page.screenshot({ path: `shots/${name}-play-mid.png` });

	for (const word of words.slice(1)) {
		await page.keyboard.type(word);
		await page.keyboard.press('Enter');
		await page.waitForTimeout(250);
	}
	await page.waitForSelector('.done .panel');
	await page.waitForTimeout(1900);
	await page.screenshot({ path: `shots/${name}-play-done.png` });
	assert.equal(await page.locator('.done .slide').count(), puzzle.g.length, 'one word card per grid word');

	// The daily is one a day: no way on to another puzzle, only a countdown to the next one.
	assert.equal(await page.locator('[data-testid=next-puzzle]').count(), 0, 'no next puzzle after the daily');
	assert.match(await page.textContent('[data-testid=next-countdown] b'), /^\d\d:\d\d:\d\d$/);

	// Share must give feedback even where the share sheet and async clipboard are missing (plain HTTP).
	await page.evaluate(() => {
		Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
		Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
		document.addEventListener('copy', () => (window.__copied = document.getSelection().toString() || document.activeElement.value));
	});
	await page.click('[data-testid=share]');
	await page.waitForSelector('[data-testid=share-status]');
	const box = await page.locator('[data-testid=share-status]').boundingBox();
	assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, 'the confirmation is on screen');
	await page.waitForTimeout(300);
	await page.screenshot({ path: `shots/${name}-play-share.png` });
	const copied = await page.evaluate(() => window.__copied);
	assert.match(copied, /Wordwave/, 'the result text was copied');
	assert.match(copied, /🟦/, 'the result text carries the grid outline');

	// Progress survives a reload; the home page counts down to the next challenge in seconds.
	await page.goto(BASE + '/');
	await page.waitForSelector('.daily .chip.on');
	assert.match(await page.locator('.streak b').innerText(), /1/);
	const before = await page.textContent('[data-testid=home-countdown] b');
	assert.match(before, /^\d\d:\d\d:\d\d$/);
	await page.waitForFunction((was) => document.querySelector('[data-testid=home-countdown] b').textContent !== was, before);
	await page.waitForTimeout(400);
	await page.screenshot({ path: `shots/${name}-home-done.png` });

	// Old practice links land on the solved daily: there is no second puzzle today.
	await page.goto(BASE + '/play/?mode=practice&band=1');
	await page.waitForSelector('.done .panel');
	await page.waitForSelector('[data-testid=next-countdown]');
	assert.equal(await page.locator('[data-testid=next-puzzle]').count(), 0);
	assert.equal(await page.locator('.done .slide').count(), puzzle.g.length);

	// Changing library after solving does not hand out another challenge today.
	await page.goto(BASE + '/');
	await page.click('[data-testid=library-nawl]');
	await page.waitForSelector('[data-testid=library-nawl].on');
	await page.waitForSelector('.pickline:has-text("明天")');
	await page.waitForSelector('[data-testid=home-countdown]');
	await page.goto(BASE + '/play/');
	await page.waitForSelector('.done .panel');
	assert.equal(await page.locator('.done .slide').count(), puzzle.g.length, 'still the solved daily');
	await context.close();
}
await browser.close();
if (errors.length) {
	console.error(errors.join('\n'));
	process.exit(1);
}
console.log('play flow ok');
