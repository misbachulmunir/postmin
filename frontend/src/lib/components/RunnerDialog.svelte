<script lang="ts">
	import { app, saveCollection } from '#lib/state.svelte';
	import { runnerApi } from '#lib/api';
	import type { RunDone } from '#lib/types';

	let { onclose }: { onclose: () => void } = $props();

	let data = $state('');
	let format = $state<'csv' | 'json'>('csv');
	let envName = $state('');
	let scripts = $state(true);
	let busy = $state(false);
	let started = $state<{ run_id: string; requests: number; rows: number } | null>(null);
	let done = $state<RunDone | null>(null);
	let error = $state<string | null>(null);


	async function start() {
		if (!app.activeCollectionId) {
			error = 'Simpan koleksi dulu sebelum menjalankan.';
			return;
		}
		busy = true;
		error = null;
		done = null;
		started = null;
		try {
			await saveFirst();
			const r = await runnerApi.start(app.activeCollectionId, {
				data,
				data_format: format,
				environment: envName || undefined,
				scripts
			});
			started = r;
			// 200 ms is plenty: each poll is one request, and the server keeps the report.
			for (let i = 0; i < 1800; i++) {
				const d = await runnerApi.poll(r.run_id);
				if (d) {
					done = d;
					break;
				}
				await new Promise((res) => setTimeout(res, 250));
			}
			if (!done) error = 'Run belum selesai setelah 7 menit. Cek server.';
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	/** The runner reads the collection from the database, so unsaved edits would be ignored. */
	async function saveFirst() {
		if (app.dirty) await saveCollection();
		if (app.error) throw new Error(app.error);
	}

	async function copy(text: string) {
		await navigator.clipboard.writeText(text);
	}
</script>

<div
	class="fixed inset-0 z-50 grid place-items-center bg-shadow/65 p-4 backdrop-blur-[2px]"
	role="dialog"
	aria-modal="true"
	aria-label="Collection Runner"
>
	<div class="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-edge bg-panel shadow-[0_24px_60px_-12px_color-mix(in_srgb,_var(--color-shadow)_67%,_transparent),0_0_0_1px_color-mix(in_srgb,_var(--color-wash)_3%,_transparent)]">
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span
				class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent"
				aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<path d="M5 4l14 8-14 8V4Z" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">Collection Runner</p>
				<p class="truncate text-[11px] text-dim">{app.collection.name}</p>
			</div>
			<button class="icon-btn ml-auto size-7" onclick={onclose} aria-label="Tutup" title="Tutup">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>

		{#if error}
			<p class="mx-4 mt-3 rounded-lg border border-danger/30 bg-danger-soft px-2.5 py-1.5 text-[11px] text-danger" role="status">{error}</p>
		{/if}

		<div class="min-h-0 flex-1 overflow-auto p-4">
			<div class="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-edge bg-panel-2/40 p-3">
				<label class="text-[11px] text-dim">
					Data (opsional)
					<select
						class="field mt-1.5 block"
						bind:value={format}
					>
						<option value="csv">CSV</option>
						<option value="json">JSON</option>
					</select>
				</label>
				<label class="text-[11px] text-dim">
					Environment
					<input
						class="field mt-1.5 block w-40"
						bind:value={envName}
						placeholder={app.environments[0]?.name ?? 'Local'}
					/>
				</label>
				<label class="flex items-center gap-1.5 text-[11px] text-dim">
					<input type="checkbox" class="size-3.5 accent-(--color-accent)" bind:checked={scripts} /> jalankan skrip
				</label>
				<button class="btn btn-primary" onclick={start} disabled={busy}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
						<path d="M6 4l14 8-14 8V4Z" />
					</svg>
					{busy ? 'Menjalankan…' : 'Jalankan'}
				</button>
				{#if started}
					<span class="text-[11px] text-dim">
						{started.requests} request × {started.rows} baris
					</span>
				{/if}
			</div>

			<textarea
				class="field h-24 w-full resize-none font-mono text-[11px]"
				bind:value={data}
				placeholder={format === 'csv' ? 'id,city\n1,Jakarta\n2,Bandung' : '[{"id":1},{"id":2}]'}
				spellcheck="false"
				aria-label="Data runner"
			></textarea>

			{#if done}
				<div class="mt-4 border-t border-edge pt-3">
					<div class="mb-2 flex flex-wrap items-center gap-2 text-xs">
						<span
							class="rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold {done.ok
								? 'border-success/30 bg-success-soft text-success'
								: 'border-danger/30 bg-danger-soft text-danger'}"
						>
							{done.report.passed}/{done.report.total} lulus
						</span>
						<span class="tabular-nums text-dim">{done.report.duration_ms} ms</span>
						<a class="btn ml-auto" href={runnerApi.junitUrl(started!.run_id)} download="junit.xml">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
								<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" />
							</svg>
							Unduh JUnit
						</a>
						<button class="btn" onclick={() => copy(done!.failures.join('\n'))} disabled={!done.failures.length}>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
								<rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
							</svg>
							Copy kegagalan
						</button>
					</div>

					{#if done.failures.length}
						<ul class="mb-2 space-y-0.5 rounded-lg border border-danger/25 bg-danger-soft/60 p-2">
							{#each done.failures as f (f)}
								<li class="font-mono text-[11px] text-danger">{f}</li>
							{/each}
						</ul>
					{/if}

					{#each done.report.rows as row (row.row)}
						<details class="mb-1 rounded-lg border border-edge bg-panel-2/40" open={!row.requests.every((r) => r.tests.every((t) => t.passed) && !r.error)}>
							<summary class="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] transition-colors hover:bg-wash/5">
								Baris {row.row}
								{#if Object.keys(row.data).length}
									<span class="text-dim">· {Object.entries(row.data).map(([k, v]) => `${k}=${v}`).join(' ')}</span>
								{/if}
							</summary>
							<div class="px-2.5 pb-2.5">
								{#each row.requests as r (r.path.join('/') + r.name)}
									<div class="mb-1 border-l-2 pl-2 {r.error || r.tests.some((t) => !t.passed) ? 'border-danger/60' : 'border-success/40'}">
										<p class="text-[11px]">
											<span class="font-mono font-bold">{r.method}</span>
											{r.path.length ? r.path.join('/') + '/' : ''}{r.name}
											<span class="tabular-nums text-dim">{r.status ?? 'ERR'} · {r.ms} ms · {r.size} B</span>
										</p>
										{#if r.error}
											<p class="font-mono text-[10px] text-danger">{r.error}</p>
										{/if}
										{#each r.tests as t (t.name)}
											<p class="font-mono text-[10px] {t.passed ? 'text-success' : 'text-danger'}">
												{t.passed ? '✓' : '✗'} {t.name}{t.error ? ` — ${t.error}` : ''}
											</p>
										{/each}
										{#each r.logs as l (l.message)}
											<p class="font-mono text-[10px] text-dim">[{l.level}] {l.message}</p>
										{/each}
									</div>
								{/each}
							</div>
						</details>
					{/each}

					{#if done.report.total === 0}
						<p class="text-[11px] text-dim">Koleksi ini tidak punya request.</p>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</div>
