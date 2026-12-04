<script lang="ts">
	import type { Result } from '../types';
	import JsonTree from './JsonTree.svelte';

	let { result, sending }: { result: Result | null; sending: boolean } = $props();

	type Tab = 'json' | 'tree' | 'raw' | 'headers' | 'cookies';
	// JSON terformat adalah tampilan yang paling sering dibaca; default ke situ.
	let tab = $state<Tab>('json');
	/** Filter hanya dipakai tab Tree; tidak ada kolom kedua, jadi satu input saja. */
	let filter = $state('');

	// Di atas ~8 MB, JSON.parse di main thread mulai terasa; tampilkan mentah.
	const TREE_LIMIT = 8 * 1024 * 1024;

	const isJson = $derived(
		!!result &&
			(result.headers.some(([k, v]) => k === 'content-type' && v.includes('json')) ||
				/^\s*[[{]/.test(result.body.slice(0, 64)))
	);
	/** Tree hanya untuk JSON yang masih terjangkau diparse di main thread. */
	const treeOk = $derived(isJson && !!result && result.body.length <= TREE_LIMIT);

	/** Body yang sudah di-pretty-print 2 spasi; `ok: false` kalau bukan JSON valid. */
	const pretty = $derived.by(() => {
		try {
			return { ok: true, text: JSON.stringify(JSON.parse(result?.body ?? ''), null, 2) };
		} catch {
			return { ok: false, text: '' };
		}
	});

	const kb = (n: number) =>
		n < 1024
			? `${n} B`
			: n < 1048576
				? `${(n / 1024).toFixed(1)} kB`
				: `${(n / 1048576).toFixed(1)} MB`;

	/** Tone per status class, so 2xx/3xx/4xx/5xx read differently instead of one color. */
	function statusClass(s: number) {
		if (s === 0) return 'text-danger bg-danger-soft border-danger/30';
		if (s < 300) return 'text-success bg-success-soft border-success/30';
		if (s < 400) return 'text-info bg-info/10 border-info/25';
		if (s < 500) return 'text-warn bg-warn-soft border-warn/30';
		return 'text-danger bg-danger-soft border-danger/30';
	}

	let copied = $state(false);
	async function copy() {
		if (!result) return;
		await navigator.clipboard.writeText(result.body);
		copied = true;
		setTimeout(() => (copied = false), 1200);
	}

	function save() {
		if (!result) return;
		const url = URL.createObjectURL(new Blob([result.body]));
		const a = document.createElement('a');
		a.href = url;
		a.download = 'response.txt';
		a.click();
		URL.revokeObjectURL(url);
	}

	const visibleTabs = $derived(
		[
			{ id: 'json', label: 'JSON' },
			{ id: 'tree', label: 'Tree' },
			{ id: 'raw', label: 'Raw' },
			{ id: 'headers', label: `Headers (${result?.headers.length ?? 0})` },
			...(result?.cookies?.length
				? [{ id: 'cookies' as Tab, label: `Cookies (${result.cookies.length})` }]
				: [])
		] as { id: Tab; label: string }[]
	);

	/** Lipat baris panjang; berguna untuk body satu baris (JSON tanpa newline). */
	let wrap = $state(true);

	const ESC: Record<string, string> = {
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;'
	};
	const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);

	/**
	 * Syntax highlight sederhana: hanya string/kunci/angka/boolean/null. Teks di dalam
	 * `<pre>` tetap identik dengan body asli (span tidak menyisipkan karakter), jadi
	 * menyalin atau `.innerText` tetap menghasilkan JSON yang valid.
	 */
	function highlightJson(text: string): string {
		const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
		let out = '';
		let last = 0;
		let m: RegExpExecArray | null;
		while ((m = re.exec(text))) {
			out += escapeHtml(text.slice(last, m.index));
			if (m[1] !== undefined) {
				const cls = m[2] ? 'text-info' : 'text-success';
				out += `<span class="${cls}">${escapeHtml(m[1])}</span>`;
				if (m[2]) out += `<span class="text-faint">${escapeHtml(m[2])}</span>`;
			} else if (m[3] !== undefined) {
				out += `<span class="text-warn">${m[3]}</span>`;
			} else {
				out += `<span class="text-accent">${m[4]}</span>`;
			}
			last = m.index + m[0].length;
		}
		return out + escapeHtml(text.slice(last));
	}

	/** Cookie Set-Cookie dipisah ke atribut supaya nama/nilai mudah dibaca. */
	function parseCookie(raw: string): { name: string; value: string; attrs: string[] } {
		const [pair, ...attrs] = raw.split(';').map((s) => s.trim());
		const i = pair.indexOf('=');
		return i < 0
			? { name: pair, value: '', attrs }
			: { name: pair.slice(0, i), value: pair.slice(i + 1), attrs };
	}
</script>

<section class="flex h-full min-h-0 flex-col" aria-label="Response">
	<!-- Status row: status badge, timings, size, then copy/save on the right. -->
	<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-edge bg-panel/30 px-3 py-2">
		<span class="caption uppercase">Response</span>
		{#if sending}
			<span class="flex items-center gap-2 text-[11.5px] text-dim">
				<span class="size-3 animate-spin rounded-full border-2 border-edge-strong border-t-accent"
				></span>
				mengirim…
			</span>
		{:else if result}
			<span class="badge-status {statusClass(result.status)}">
				{result.status || 'ERR'}{result.statusText ? ` ${result.statusText}` : ''}
			</span>
			<span class="flex items-center gap-2.5 font-mono text-[10.5px] text-faint">
				<span title="Total waktu"><span class="text-dim">{result.total_ms} ms</span></span>
				{#if result.meta}
					<span title="Time to first byte">ttfb <span class="text-dim"
							>{result.meta.timings.ttfb_ms} ms</span
						></span>
					<span title="DNS resolve">dns <span class="text-dim"
							>{result.meta.timings.resolve_ms} ms</span
						></span>
				{/if}
				<span title="Ukuran body">{kb(result.body_bytes)}</span>
			</span>
			{#if result.meta?.missing_vars?.length}
				<span
					class="rounded-md border border-warn/30 bg-warn-soft px-2 py-0.5 text-[10.5px] text-warn"
					title="Variabel tidak terdefinisi"
				>
					{result.meta.missing_vars.join(', ')} tidak terdefinisi
				</span>
			{/if}
			<div class="ml-auto flex gap-1.5">
				<button class="btn" onclick={copy} title="Salin body response ke clipboard">
					{#if copied}
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M20 6 9 17l-5-5" />
						</svg>
					{:else}
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
						</svg>
					{/if}
					{copied ? '✓ Tersalin' : 'Copy'}
				</button>
				<button class="btn" onclick={save} title="Unduh body response sebagai file">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
						<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" />
					</svg>
					Save
				</button>
			</div>
		{:else}
			<span class="text-[11.5px] text-faint">
				Belum ada response. Tekan <span class="text-dim">Send</span> atau ⌘/Ctrl + Enter.
			</span>
		{/if}
	</div>

	{#if result}
		<div class="flex flex-none items-center gap-1 overflow-x-auto border-b border-edge px-2 py-1.5">
			{#each visibleTabs as t (t.id)}
				<button
					class="tab {tab === t.id ? 'tab-on' : ''}"
					aria-pressed={tab === t.id}
					onclick={() => (tab = t.id)}
				>
					{t.label}
				</button>
			{/each}
				{#if treeOk && tab === 'tree'}
					<input
						class="field ml-1.5 w-44 py-0.5"
						bind:value={filter}
						placeholder="cari key/nilai…"
						aria-label="Cari di response"
					/>
				{/if}
				{#if tab === 'json' || tab === 'raw'}
					<button
						class="btn ml-auto min-w-0 flex-none px-2 py-0.5 text-[10.5px]"
						aria-pressed={wrap}
						aria-label="Lipat baris"
						title="Lipat baris panjang"
						onclick={() => (wrap = !wrap)}
					>
						<span class="truncate">Lipat</span>
					</button>
				{/if}
		</div>

		<!-- Satu jendela: isi panel mengikuti tab yang dipilih (JSON/Tree/Raw/Headers). -->
		<div class="flex min-h-0 flex-1">
			<div class="flex min-h-0 flex-1 flex-col bg-bg">
				{#if tab === 'headers'}
					<div class="flex-1 overflow-auto p-3 font-mono text-[11.5px]">
						{#if result.headers.length === 0}
							<div class="empty"><span>Tidak ada header pada response ini.</span></div>
						{:else}
							<div class="mb-1 flex gap-3 border-b border-edge px-1 pb-1.5">
								<span class="caption w-56 flex-none uppercase">Header</span>
								<span class="caption flex-1 uppercase">Value</span>
							</div>
							{#each result.headers as [k, v] (k + v)}
								<div class="flex gap-3 rounded-md border-b border-edge/40 px-1 py-1 transition-colors last:border-0 hover:bg-wash/[0.03]">
									<span class="w-56 flex-none break-all text-info/90">{k}</span>
									<span class="min-w-0 flex-1 break-all text-ink/85">{v}</span>
								</div>
							{/each}
						{/if}
					</div>
				{:else if tab === 'json'}
					<!-- Satu `pre`: isi tetap teks asli (span highlight tidak menambah karakter),
					     jadi copy/innerText masih JSON yang valid. -->
					<pre
						class="flex-1 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed {wrap
							? 'whitespace-pre-wrap break-words'
							: 'whitespace-pre'}"><code class="font-mono">{@html pretty.ok ? highlightJson(pretty.text) : escapeHtml(result.body)}</code></pre>
				{:else if tab === 'tree' && treeOk}
					<div class="min-h-0 flex-1 overflow-auto" aria-label="Tree response">
						<JsonTree text={result.body} {filter} />
					</div>
				{:else if tab === 'tree'}
					<div
						class="border-b border-warn/25 bg-warn-soft px-3 py-1.5 text-[11px] text-warn"
						role="status"
					>
						Body {kb(result.body.length)} melebihi batas tree (8 MB). Buka tab Raw.
					</div>
				{:else if tab === 'cookies'}
					<div class="flex-1 overflow-auto p-3">
						{#if !result.cookies?.length}
							<div class="empty"><span>Tidak ada cookie pada response ini.</span></div>
						{:else}
							<div class="mb-1 flex gap-3 border-b border-edge px-1 pb-1.5">
								<span class="caption w-44 flex-none uppercase">Nama</span>
								<span class="caption w-56 flex-none uppercase">Nilai</span>
								<span class="caption flex-1 uppercase">Atribut</span>
							</div>
							{#each result.cookies as c, i (i)}
								{@const p = parseCookie(c)}
								<div class="flex gap-3 rounded-md border-b border-edge/40 px-1 py-1 last:border-0 hover:bg-wash/[0.03]">
									<span class="w-44 flex-none break-all font-mono text-[11px] text-info/90">{p.name}</span>
									<span class="w-56 flex-none break-all font-mono text-[11px] text-ink/85">{p.value}</span>
									<span class="min-w-0 flex-1 break-all font-mono text-[10.5px] text-dim">{p.attrs.join('; ')}</span>
								</div>
							{/each}
						{/if}
					</div>
				{:else}
					<pre
						class="flex-1 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed {wrap
							? 'whitespace-pre-wrap break-all'
							: 'whitespace-pre'}">{result.body}</pre>
				{/if}
			</div>
		</div>
	{:else if !sending}
		<div class="empty flex-1">
			<span>
				Response akan muncul di sini.<br />Status, waktu, dan body ditampilkan apa adanya dari target.
			</span>
		</div>
	{/if}
</section>
