<script lang="ts">
	import { fetchPublicCollection } from '#lib/api';
	import type { Collection, ReqDef } from '#lib/types';

	let collection = $state<Collection | null>(null);
	let needPassword = $state(false);
	let password = $state('');
	let error = $state<string | null>(null);
	let loading = $state(true);
	let openId = $state<string | null>(null);

	// Route ini adalah SPA statis: token dibaca dari URL apa adanya supaya tidak
	// bergantung pada state router yang bisa kosong saat hidrasi pertama.
	const token = $derived(
		typeof window === 'undefined' ? '' : location.pathname.replace(/^\/p\//, '').split('/')[0]
	);

	async function load(withPassword?: string) {
		loading = true;
		error = null;
		try {
			const r = await fetchPublicCollection(token, withPassword);
			collection = r.collection as Collection;
			needPassword = false;
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			// 401 berarti link berpassword: tampilkan form, bukan error keras.
			if (msg.toLowerCase().includes('password')) {
				needPassword = true;
			} else {
				error = msg;
			}
		} finally {
			loading = false;
		}
	}

	// Dua hal yang harus defensif di sini:
	// 1. Dokumen dari server tidak membawa `id` (itu konsep UI), jadi index dipakai.
	// 2. Core menghilangkan array kosong saat serialisasi, jadi `requests`/`folders`
	//    bisa `undefined` untuk folder yang belum punya isi.
	function allRequests(c: Collection): (ReqDef & { _key: string })[] {
		const out: ReqDef[] = [...(c.requests ?? [])];
		const walk = (fs: Collection['folders'] | undefined) => {
			for (const f of fs ?? []) {
				out.push(...(f.requests ?? []));
				walk(f.folders);
			}
		};
		walk(c.folders);
		return out.map((r, i) => ({ ...r, _key: `${i}-${r.name}` }));
	}

	$effect(() => {
		if (token) load();
	});
</script>

<div class="mx-auto max-w-3xl p-6">
	<header class="mb-4 border-b border-edge pb-3">
		<h1 class="text-lg font-semibold tracking-tight">
			{collection?.name ?? 'Koleksi dibagikan'}
		</h1>
		<p class="text-[11px] text-dim">Read-only · dibagikan lewat postmin</p>
	</header>

	{#if loading}
		<p class="text-dim">memuat…</p>
	{:else if needPassword}
		<form
			class="max-w-sm"
			onsubmit={(e) => {
				e.preventDefault();
				load(password);
			}}
		>
			<label class="mb-2 block text-[11px] text-dim">
				Link ini dilindungi password.
				<input
					class="field mt-1.5 block w-full"
					type="password"
					bind:value={password}
					required
					autocomplete="current-password"
					aria-label="Password link"
				/>
			</label>
			<button class="btn btn-primary px-3 py-1.5 text-xs" type="submit">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
					<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
				</svg>
				Buka
			</button>
		</form>
	{:else if error}
		<p class="rounded bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>
	{:else if collection}
		<ul class="space-y-1">
			{#each allRequests(collection) as r (r._key)}
				<li>
					<button
						class="flex w-full items-center gap-2 rounded border border-edge bg-panel px-3 py-2 text-left text-xs hover:bg-wash/5"
						onclick={() => (openId = openId === r._key ? null : r._key)}
					>
					<span class="w-14 flex-none font-mono text-[10px] font-bold text-accent">{r.method}</span>
					<span class="truncate">{r.name}</span>
					<span class="ml-auto text-faint" aria-hidden="true">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3" aria-hidden="true">
							{#if openId === r._key}
								<path d="m6 9 6 6 6-6" />
							{:else}
								<path d="m9 6 6 6-6 6" />
							{/if}
						</svg>
					</span>
					</button>
					{#if openId === r._key}
						<pre class="mt-1 overflow-auto rounded border border-edge bg-bg p-2 font-mono text-[11px] whitespace-pre-wrap">{r.url}</pre>
					{/if}
				</li>
			{:else}
				<li class="text-dim">Koleksi ini kosong.</li>
			{/each}
		</ul>
		<p class="mt-4 text-[11px] text-dim">
			Nilai secret tidak disertakan dalam koleksi yang dibagikan: nilainya diganti
			<code>&#123;&#123;secret}}</code>.
		</p>
	{/if}
</div>
