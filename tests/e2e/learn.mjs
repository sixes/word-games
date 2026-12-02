// Runs a full learning session (with one deliberate miss), clears the notebook, then visits the other pages.
import assert from 'node:assert/strict';
import { BASE, DESKTOP, MOBILE, launch, open } from './browser.mjs';

const STEP =
	'[data-testid=learn-done], [data-testid=got-it], [data-testid=option-right]:not([disabled]), [data-testid=answer]:not([readonly]), [data-testid=continue], [data-testid=match-en]:not([disabled]), [data-testid=tile]:not([disabled])';

/** Answers one multiple-choice, matching or letter-tile step correctly. */
async function solve(page, id) {
	if (id === 'option-right') {
		await page.click('[data-testid=option-right]');
		await page.waitForSelector('[data-testid=option-right][disabled]');
	} else if (id === 'match-en') {
		for (const w of await page.$$eval('[data-testid=match-en]', (els) => els.map((el) => el.dataset.w))) {
			await page.click(`[data-testid=match-en][data-w="${w}"]`);
			await page.click(`[data-testid=match-zh][data-w="${w}"]`);
		}
		await page.waitForSelector('[data-testid=match]', { state: 'detached' });
	} else if (id === 'tile') {
		const target = await page.getAttribute('[data-testid=build]', 'data-target');
		for (const ch of target) await page.click(`[data-testid=tile][data-ch="${ch}"]:not([disabled])`);
		await page.waitForSelector('[data-testid=build].good');
	}
}

const browser = await launch();
const errors = [];
for (const [name, viewport] of [['mobile', MOBILE], ['desktop', DESKTOP]]) {
	const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: name === 'mobile' });
	const page = await context.newPage();
	page.on('pageerror', (error) => errors.push(name + ': ' + error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(name + ': ' + message.text()));

	await open(page, '/learn/');
	await page.waitForSelector('[data-testid=start]');
	await page.waitForTimeout(700);
	await page.screenshot({ path: `shots/${name}-learn-lobby.png` });
	await page.click('[data-testid=start]');

	const shot = new Set();
	let missed = false;
	let sawRetry = false;
	for (let guard = 0; guard < 200; guard++) {
		const seen = await page.waitForSelector(STEP);
		const id = await seen.getAttribute('data-testid');
		if (id === 'learn-done') break;
		if (!shot.has(id)) {
			shot.add(id);
			await page.waitForTimeout(500);
			await page.screenshot({ path: `shots/${name}-learn-${id}.png` });
		}
		if (id === 'got-it') await page.click('[data-testid=got-it]');
		else if (id === 'match-en' || id === 'tile') await solve(page, id);
		else if (id === 'option-right') {
			if (name === 'desktop' && guard % 2) {
				const index = await page.$$eval('.option', (els) => els.findIndex((el) => el.dataset.testid === 'option-right'));
				await page.keyboard.press(String(index + 1));
			} else await page.click('[data-testid=option-right]');
			await page.waitForSelector('[data-testid=option-right][disabled]');
		} else if (id === 'answer') {
			const target = await seen.getAttribute('data-target');
			if (!missed) {
				missed = true;
				await page.fill('[data-testid=answer]', 'zzz');
				await page.keyboard.press('Enter');
				await page.waitForSelector('[data-testid=continue]');
				await page.waitForTimeout(400);
				await page.screenshot({ path: `shots/${name}-learn-miss.png` });
				assert.equal(await page.textContent('.combo'), ' 0', 'combo resets after a miss');
				await page.keyboard.press('Enter');
				sawRetry = true;
			} else {
				await page.fill('[data-testid=answer]', target.toUpperCase());
				await page.keyboard.press('Enter');
				await page.waitForSelector('[data-testid=answer][readonly]');
			}
		} else await page.click('[data-testid=continue]');
	}
	await page.waitForSelector('[data-testid=learn-done]');
	assert.ok(sawRetry, 'a miss was exercised');
	assert.ok(shot.has('match-en'), 'the session included a matching round');
	assert.equal(await page.locator('[data-testid=missed] .chip').count(), 1, 'the missed word is listed');
	await page.waitForTimeout(1200);
	await page.screenshot({ path: `shots/${name}-learn-done.png` });
	const stats = await page.$$eval('.stats .count b', (els) => els.map((el) => el.textContent));
	assert.equal(stats[1], '10', 'ten new words introduced');
	assert.notEqual(stats[0], '100%', 'the miss shows in accuracy');

	const progress = await page.evaluate(
		() =>
			new Promise((resolve) => {
				const open = indexedDB.open('wordwave');
				open.onsuccess = () => {
					const all = open.result.transaction('progress').objectStore('progress').getAll();
					all.onsuccess = () => resolve(all.result);
				};
			})
	);
	assert.equal(progress.length, 10);
	assert.ok(progress.every((p) => p.state === 'learning' && p.box === 1 && p.due > p.introducedAt));
	assert.equal(progress.filter((p) => p.typedCorrect === 1).length, 9, 'the missed word gets no typing credit');
	assert.deepEqual(progress.filter((p) => p.drill).map((p) => [p.drill, p.missed]), [[2, 1]], 'the missed word is in the notebook');

	// The daily quota is used up; the lobby offers extra words instead.
	await page.click('.done button.btn');
	await page.waitForSelector('[data-testid=more]');
	await page.screenshot({ path: `shots/${name}-learn-clear.png` });

	// The missed word sits in the notebook until it is answered correctly in two practice rounds.
	const forms = new Set();
	for (const left of ['1', '0']) {
		assert.notEqual(await page.textContent('[data-testid=notebook-count]'), '0');
		await page.click('[data-testid=drill]');
		const seen = await page.waitForSelector(STEP);
		const id = await seen.getAttribute('data-testid');
		forms.add(await page.textContent('.tag'));
		await page.waitForTimeout(400);
		await page.screenshot({ path: `shots/${name}-drill-${left}.png` });
		await solve(page, id);
		await page.waitForSelector('[data-testid=learn-done]');
		await page.click('.done button.btn');
		await page.waitForFunction((n) => document.querySelector('[data-testid=notebook-count]')?.textContent === n, left);
	}
	assert.equal(forms.size, 2, 'practice rounds use different forms: ' + [...forms].join(', '));
	assert.equal(await page.locator('[data-testid=drill]').count(), 0, 'nothing left to practise');

	await page.goto(BASE + '/words/');
	await page.waitForSelector('.grid .item.learning');
	assert.equal(await page.$$eval('.grid .item.learning', (els) => els.length), 10);
	await page.waitForTimeout(500);
	await page.screenshot({ path: `shots/${name}-words.png` });
	assert.match(await page.textContent('.legend .chip.hard'), /0/);
	// Band 1 holds 500 words: they come 60 to a page.
	assert.equal(await page.locator('.grid .item').count(), 60);
	assert.match(await page.textContent('[data-testid=page-range]'), /1–60 \/ 500/);
	await page.click('[data-testid=page-next]');
	await page.waitForFunction(() => document.querySelector('[data-testid=page-range]').textContent.includes('61–120'));
	assert.equal(await page.textContent('.grid .item .rank'), '61');
	await page.click('.pager .step:has-text("9")');
	assert.equal(await page.locator('.grid .item').count(), 20, 'the last page holds the remainder');
	assert.equal(await page.locator('[data-testid=page-next]').isDisabled(), true);
	await page.fill('.search', 'ocean');
	await page.waitForSelector('.grid .item');
	await page.click('.grid .item');

	await page.waitForSelector('[data-testid=toggle-known]');
	await page.click('[data-testid=toggle-known]');
	await page.waitForSelector('.state.known');
	await page.waitForTimeout(400);
	await page.screenshot({ path: `shots/${name}-word.png` });

	await page.goto(BASE + '/me/');
	await page.waitForSelector('.tiles');
	await page.waitForTimeout(900);
	assert.match(await page.textContent('.hero'), /1\s/);
	await page.screenshot({ path: `shots/${name}-me.png`, fullPage: true });
	await page.click('.seg button:has-text("English")');
	await page.waitForSelector('h1:has-text("My progress")');

	await page.goto(BASE + '/about/');
	await page.waitForSelector('h1:has-text("About Wordwave")');
	await page.screenshot({ path: `shots/${name}-about.png`, fullPage: true });
	await context.close();
}
await browser.close();
if (errors.length) {
	console.error(errors.join('\n'));
	process.exit(1);
}
console.log('learn flow ok');
