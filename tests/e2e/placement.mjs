// A first visit lands on the level test; its result sets where new words start.
import assert from 'node:assert/strict';
import { BASE, DESKTOP, MOBILE, launch } from './browser.mjs';

const browser = await launch();
const errors = [];
for (const [name, viewport] of [['mobile', MOBILE], ['desktop', DESKTOP]]) {
	const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: name === 'mobile' });
	const page = await context.newPage();
	page.on('pageerror', (error) => errors.push(name + ': ' + error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(name + ': ' + message.text()));

	await page.goto(BASE + '/learn/');
	await page.waitForURL(/\/test\/\?next=%2Flearn%2F/);
	// First the welcome: what the app focuses on, and which library to study.
	await page.waitForSelector('[data-testid=welcome-next]:not([disabled])');
	assert.match(await page.textContent('[data-testid=welcome]'), /高频词/);
	assert.equal(await page.locator('[data-testid=welcome] .lib').count(), 5);
	await page.waitForTimeout(500);
	await page.screenshot({ path: `shots/${name}-welcome.png` });
	await page.click('[data-testid=welcome-ngsl_s]');
	await page.click('[data-testid=welcome-ngsl]');
	await page.click('[data-testid=welcome-next]');
	await page.waitForSelector('[data-testid=start-test]:not([disabled])');
	await page.waitForTimeout(500);
	await page.screenshot({ path: `shots/${name}-test-intro.png` });
	await page.click('[data-testid=start-test]');

	// Know bands 1 and 2, then run out of words in band 3: one wrong guess and the rest unknown.
	for (let i = 0; i < 15; i++) {
		await page.waitForSelector('[data-testid=test-right]:not([disabled])');
		if (i === 3) {
			await page.waitForTimeout(400);
			await page.screenshot({ path: `shots/${name}-test-question.png` });
		}
		if (i < 10) {
			if (name === 'desktop' && i % 2) {
				const index = await page.$$eval('.option', (els) => els.findIndex((el) => el.dataset.testid === 'test-right'));
				await page.keyboard.press(String(index + 1));
			} else await page.click('[data-testid=test-right]');
		} else if (i === 10) await page.click('[data-testid=test-wrong]');
		else await page.click('[data-testid=test-unsure]');
		await page.waitForSelector('[data-testid=test-right][disabled], [data-testid=test-result]');
	}
	await page.waitForSelector('[data-testid=test-result]');
	await page.waitForTimeout(600);
	await page.screenshot({ path: `shots/${name}-test-result.png` });
	assert.equal(await page.textContent('[data-testid=test-estimate]'), '1,000');
	assert.equal(await page.locator('.line.untested').count(), 3, 'bands 4 to 6 were never asked');

	await page.click('[data-testid=test-done]');
	await page.waitForURL(/\/learn\/$/);
	await page.waitForSelector('.bands .chip.on');
	assert.match(await page.textContent('.bands .chip.on'), /3/, 'new words start from band 3');

	// The test is only forced once, and the result shows up on the Me page.
	await page.goto(BASE + '/');
	await page.waitForSelector('[data-testid=library-ngsl].on');
	assert.equal(new URL(page.url()).pathname, '/');
	await page.goto(BASE + '/me/');
	await page.waitForSelector('[data-testid=retake]:has-text("重测")');
	assert.match(await page.textContent('section:has([data-testid=retake])'), /1000/);
	await page.screenshot({ path: `shots/${name}-me-level.png`, fullPage: true });
	// A retake goes straight to the test, without the welcome.
	await page.click('[data-testid=retake]');
	await page.waitForSelector('[data-testid=start-test]');
	assert.equal(await page.locator('[data-testid=welcome]').count(), 0);
	await context.close();

	// Landing on a word page is left alone, but the first move into the app goes through the test.
	const late = await browser.newContext({ viewport });
	const visitor = await late.newPage();
	await visitor.goto(BASE + '/word/ocean/');
	await visitor.waitForSelector('nav a[href="/"]');
	await visitor.waitForTimeout(800);
	assert.equal(new URL(visitor.url()).pathname, '/word/ocean/');
	await visitor.click('nav a[href="/"]');
	await visitor.waitForSelector('[data-testid=welcome-next]');
	await late.close();
}
await browser.close();
if (errors.length) {
	console.error(errors.join('\n'));
	process.exit(1);
}
console.log('level test ok');
