// E2E: isi sidebar tidak boleh keluar dari panelnya di lebar berapa pun.
// Diuji di panel Koleksi, Env, dan History, dengan koleksi bersarang dan variabel panjang.
import { chromium } from '/tmp/node_modules/playwright/index.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8117';
const tag = Date.now();

const assert = (c, m) => {
	if (!c) throw new Error('FAIL: ' + m);
	console.log('ok  ' + m);
};

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => {
	if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errs.push(m.text());
});

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('form', { timeout: 15000 });
await page.getByRole('button', { name: /Belum punya akun/ }).click();
await page.fill('input[type="email"]', `fit${tag}@t.dev`);
await page.fill('input[type="password"]', 'supersecret');
await page.getByRole('button', { name: 'Daftar', exact: true }).click();
await page.waitForSelector('aside', { timeout: 15000 });

// Koleksi dengan folder bersarang dan nama panjang: lebar konten maksimal.
await page.evaluate(async ({ tag }) => {
	const ws = (await (await fetch('/api/workspaces', { credentials: 'same-origin' })).json())
		.workspaces[0].id;
	const req = (name) => ({ name, method: 'GET', url: 'https://x.test/' + name, headers: {} });
	await fetch(`/api/workspaces/${ws}/collections`, {
		method: 'POST',
		credentials: 'same-origin',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			name: `Rapi ${tag}`,
			collection: {
				schema_version: 1,
				name: `Rapi ${tag}`,
				vars: {},
				headers: {},
				auth: { type: 'none' },
				headers_enabled: true,
				auth_enabled: true,
				requests: [req('root-satu')],
				folders: [
					{
						name: 'folder-panjang-sekali',
						headers: {},
						auth: { type: 'inherit' },
						headers_enabled: true,
						auth_enabled: true,
						requests: [req('satu')],
						folders: [
							{
								name: 'nested-dalam',
								headers: {},
								auth: { type: 'inherit' },
								headers_enabled: true,
								auth_enabled: true,
								requests: [req('dua')],
								folders: []
							}
						]
					}
				]
			}
		})
	});
}, { tag });
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('select[aria-label="Koleksi"]', { timeout: 15000 });

// Variabel panjang: dulu baris variabel memakai input w-40 tetap dan tombol Simpan ml-auto.
await page.getByRole('button', { name: 'Env', exact: true }).click();
for (const [name, value] of [
	['base_url_panjang_sekali', 'https://api.contoh.test/v1'],
	['token', 'abcdefghijklmnop'],
	['x', '1']
]) {
	await page.getByRole('button', { name: 'Variabel' }).click();
	const names = page.getByLabel('Nama variabel');
	await names.last().fill(name);
	await names.last().press('Tab');
	const values = page.locator('aside input:not([aria-label="Nama variabel"])');
	await values.last().fill(value);
	await values.last().press('Tab');
}
await page.getByRole('button', { name: 'Koleksi', exact: true }).click();
await page.waitForTimeout(300);

/** Semua elemen di dalam panel yang melewati tepi panel (kiri atau kanan). */
async function overflow() {
	return page.evaluate(() => {
		const aside = document.querySelector('aside');
		const box = aside.getBoundingClientRect();
		const bad = [];
		for (const el of aside.querySelectorAll('*')) {
			const r = el.getBoundingClientRect();
			if (!r.width && !r.height) continue;
			const over = Math.max(r.right - box.right, box.left - r.left, 0);
			if (over > 0.5) {
				bad.push({
					tag: el.tagName.toLowerCase(),
					label: (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '')
						.replace(/\s+/g, ' ')
						.trim()
						.slice(0, 32),
					over: Math.round(over)
				});
			}
		}
		const seen = new Set();
		return bad.filter((x) => {
			const k = x.tag + x.label + x.over;
			if (seen.has(k)) return false;
			seen.add(k);
			return true;
		});
	});
}

/** Tombol header tidak boleh bertumpuk satu sama lain. */
async function collisions() {
	return page.evaluate(() => {
		const btns = [...document.querySelectorAll('aside header button')].filter(
			(b) => b.getBoundingClientRect().width > 0
		);
		const hits = [];
		for (let i = 0; i < btns.length; i++) {
			for (let j = i + 1; j < btns.length; j++) {
				const a = btns[i].getBoundingClientRect();
				const c = btns[j].getBoundingClientRect();
				const overlap =
					a.right > c.left + 0.5 &&
					c.right > a.left + 0.5 &&
					a.bottom > c.top + 0.5 &&
					c.bottom > a.top + 0.5;
				if (overlap) {
					hits.push(
						`${btns[i].getAttribute('aria-label') || btns[i].textContent.trim()} X ${
							btns[j].getAttribute('aria-label') || btns[j].textContent.trim()
						}`
					);
				}
			}
		}
		return hits;
	});
}

for (const w of [200, 240, 288, 420]) {
	await page.evaluate((w) => localStorage.setItem('postmin.sidebar', String(w)), w);
	await page.reload({ waitUntil: 'load' });
	await page.waitForSelector('aside', { timeout: 15000 });
	await page.waitForTimeout(400);

	const overKoleksi = await overflow();
	assert(overKoleksi.length === 0, `panel Koleksi muat di ${w}px (${overKoleksi.length} elemen melimpah)`);
	const hitsKoleksi = await collisions();
	assert(hitsKoleksi.length === 0, `tombol header tidak bertumpuk di ${w}px`);

	await page.getByRole('button', { name: 'Env', exact: true }).click();
	await page.waitForTimeout(350);
	const overEnv = await overflow();
	assert(overEnv.length === 0, `panel Env muat di ${w}px (${overEnv.length} elemen melimpah)`);

	await page.getByRole('button', { name: 'History', exact: true }).click();
	await page.waitForTimeout(350);
	const overHistory = await overflow();
	assert(overHistory.length === 0, `panel History muat di ${w}px (${overHistory.length} elemen melimpah)`);

	await page.getByRole('button', { name: 'Koleksi', exact: true }).click();
	await page.waitForTimeout(250);
}

// Aksi per-request tidak lagi menambah lebar baris (menumpang di atas baris).
await page.evaluate(() => localStorage.setItem('postmin.sidebar', '200'));
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('aside', { timeout: 15000 });
await page.waitForTimeout(400);
const rowW = await page.evaluate(() => {
	const row = document.querySelector('aside nav button.row');
	const aside = document.querySelector('aside');
	return { row: Math.round(row.getBoundingClientRect().width), aside: Math.round(aside.getBoundingClientRect().width) };
});
assert(rowW.row <= rowW.aside, `baris request tidak melebar (${rowW.row} <= ${rowW.aside})`);

const actionInPanel = await page.evaluate(() => {
	const aside = document.querySelector('aside').getBoundingClientRect();
	const acts = [...document.querySelectorAll('aside .actions button')];
	if (!acts.length) return null;
	return acts.every((b) => {
		const r = b.getBoundingClientRect();
		return r.right <= aside.right + 0.5 && r.left >= aside.left - 0.5;
	});
});
assert(actionInPanel === true, 'tombol aksi request berada di dalam panel');

assert(errs.length === 0, `tidak ada error console (${errs.length})`);
if (errs.length) console.log(errs.join('\n'));

await browser.close();
console.log('\nSEMUA LULUS');
