// E2E fitur request: duplikat, salin cURL, history isi-request, lipat panel koleksi.
import { chromium } from '/tmp/node_modules/playwright/index.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8117';
const tag = Date.now();

const assert = (c, m) => {
	if (!c) throw new Error('FAIL: ' + m);
	console.log('ok  ' + m);
};

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => {
	if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errs.push(m.text());
});

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('form', { timeout: 15000 });
await page.getByRole('button', { name: /Belum punya akun/ }).click();
await page.fill('input[type="email"]', `reqf${tag}@t.dev`);
await page.fill('input[type="password"]', 'supersecret');
await page.getByRole('button', { name: 'Daftar', exact: true }).click();
await page.waitForSelector('aside', { timeout: 15000 });

// Environment: variabel supaya cURL terbukti sudah resolve.
await page.getByRole('button', { name: 'Env', exact: true }).click();
for (const [name, value] of [
	['base_url', 'https://httpbin.org'],
	['token', 'demo-token']
]) {
	await page.getByRole('button', { name: '+ Variabel' }).click();
	const names = page.getByLabel('Nama variabel');
	await names.last().fill(name);
	await names.last().press('Tab');
	const values = page.locator('aside input:not([aria-label="Nama variabel"])');
	await values.last().fill(value);
	await values.last().press('Tab');
}
await page.locator('aside button.ml-auto').click();
await page.waitForTimeout(600);
await page.getByRole('button', { name: 'Koleksi', exact: true }).click();
await page.waitForTimeout(300);

const rows = page.locator('aside nav[aria-label="Koleksi"] button.row');
const before = await rows.count();

// ---------- duplikat request
await page.locator('aside nav button.row', { hasText: 'GET query' }).first().hover();
await page.getByRole('button', { name: 'Duplikat request GET query' }).click();
await page.waitForTimeout(300);
assert((await rows.count()) === before + 1, `duplikat menambah baris tree (${before} -> ${before + 1})`);
assert(
	await page.locator('aside nav button.row', { hasText: 'GET query copy' }).first().isVisible(),
	'duplikat tampil dengan nama unik'
);
assert(
	await page.getByRole('button', { name: 'GET query copy', exact: true }).first().isVisible(),
	'tab duplikat langsung terbuka'
);

// ---------- salin cURL: URL, auth, dan variabel
await page.locator('aside nav button.row', { hasText: 'Bearer auth' }).first().hover();
await page.getByRole('button', { name: 'Salin Bearer auth ke papan klip' }).click();
await page.waitForTimeout(300);
const clip = await page.evaluate(() => navigator.clipboard.readText());
assert(clip.startsWith('curl '), 'cURL tersalin ke clipboard');
assert(clip.includes('https://httpbin.org/headers'), 'cURL memakai URL request dengan variabel ter-resolve');
assert(clip.includes('Authorization: Bearer demo-token'), 'auth request menjadi header Authorization');
assert(!clip.includes('{{'), 'tidak ada placeholder tersisa di cURL');

// ---------- history mengisi request
await page.locator('aside nav button.row', { hasText: 'Health API' }).first().click();
const url = page.getByLabel('URL', { exact: true });
await url.fill('https://httpbin.org/get');
await url.press('Tab');
await page.getByRole('button', { name: 'Send', exact: true }).click();
await page.waitForSelector('text=200 OK', { timeout: 30000 });

await page.getByRole('button', { name: 'History', exact: true }).click();
await page.waitForTimeout(1000);
const entry = page.locator('aside button[aria-label^="Isi request dari history"]').first();
await entry.waitFor({ timeout: 10000 });
assert(await entry.isVisible(), 'history menampilkan entri yang bisa diklik');
await entry.click();
await page.waitForTimeout(400);
assert(
	(await page.getByLabel('URL', { exact: true }).inputValue()) === 'https://httpbin.org/get',
	'history mengisi URL request aktif'
);
assert(
	await page.getByRole('button', { name: 'Koleksi', exact: true }).getAttribute('aria-current').then((v) => v === 'page'),
	'kembali ke panel koleksi setelah memilih history'
);

// ---------- lipat dan tampilkan panel koleksi
await page.getByRole('button', { name: 'Sembunyikan panel koleksi' }).click();
await page.waitForTimeout(300);
assert(!(await page.locator('aside').isVisible()), 'panel koleksi tersembunyi saat dilipat');
await page.getByRole('button', { name: 'Tampilkan panel koleksi' }).click();
await page.waitForTimeout(300);
assert(await page.locator('aside').isVisible(), 'panel koleksi kembali tampil');

// ---------- pilihan bertahan setelah reload
await page.getByRole('button', { name: 'Sembunyikan panel koleksi' }).click();
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('main', { timeout: 15000 });
await page.waitForTimeout(600);
assert(!(await page.locator('aside').isVisible()), 'status terlipat bertahan setelah reload');
await page.getByRole('button', { name: 'Tampilkan panel koleksi' }).click();
await page.waitForTimeout(300);

assert(errs.length === 0, `tidak ada error console (${errs.length})`);
if (errs.length) console.log(errs.join('\n'));

await browser.close();
console.log('\nSEMUA LULUS');
