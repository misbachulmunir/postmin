<script lang="ts">
	import { app, loadWorkspaceData } from '#lib/state.svelte';
	import { shareApi } from '#lib/api';

	let { onclose }: { onclose: () => void } = $props();

	let busy = $state(false);
	let error = $state<string | null>(null);
	let flash = $state<string | null>(null);

	// --- export
	let exportFormat = $state('postman');
	let exportPreview = $state('');

	// --- import
	let importFormat = $state('json');
	let importName = $state('Imported');
	let importContent = $state('');

	async function previewExport() {
		if (!app.activeCollectionId) {
			error = 'Simpan koleksi dulu.';
			return;
		}
		try {
			exportPreview = await shareApi.exportText(app.activeCollectionId, exportFormat);
			flash = `Export ${exportFormat} siap (${new Blob([exportPreview]).size} byte)`;
			error = null;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}

	function downloadExport() {
		if (!exportPreview) return;
		const ext = exportFormat === 'yaml' ? 'yaml' : 'json';
		const url = URL.createObjectURL(new Blob([exportPreview]));
		const a = document.createElement('a');
		a.href = url;
		a.download = `${app.collection.name}.${ext}`;
		a.click();
		URL.revokeObjectURL(url);
	}

	async function doImport() {
		if (!app.wsId || !importContent.trim()) return;
		busy = true;
		error = null;
		try {
			const r = await shareApi.importCollection(
				app.wsId,
				importFormat,
				importName.trim() || 'Imported',
				importContent
			);
			flash = `Import berhasil: ${r.name} (${r.requests} request)`;
			importContent = '';
			await loadWorkspaceData();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	/**
	 * Reads a picked file into the textarea instead of posting it as a blob: import is one
	 * endpoint that takes text, and showing what will be imported beats trusting a filename.
	 */
	async function loadFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		error = null;
		// Matches POSTMIN_MAX_BODY_BYTES (10 MB). Rejecting in the browser gives a clear
		// message instead of a 413 after a long upload.
		if (file.size > 10 * 1024 * 1024) {
			error = `File ${(file.size / 1048576).toFixed(1)} MB terlalu besar (maks 10 MB).`;
			input.value = '';
			return;
		}
		try {
			importContent = await file.text();
			// A filename is the most reliable hint about the intended format. `.json` is the
			// fallback, so it must be the last branch: `insomnia-x.json` is Insomnia, not
			// generic JSON.
			const name = file.name.toLowerCase();
			if (name.includes('insomnia')) importFormat = 'insomnia';
			else if (name.includes('postman')) importFormat = 'postman';
			else if (name.includes('openapi') || name.includes('swagger')) importFormat = 'openapi';
			else if (name.endsWith('.har') || name.includes('har')) importFormat = 'har';
			else if (name.endsWith('.json')) importFormat = 'json';
			// Picking a file is a fresh import: take its name, otherwise the second import
			// collides with the first one's collection name (409 name_taken).
			importName = file.name.replace(/\.(json|txt|har)$/i, '').slice(0, 80);
			flash = `${file.name} dimuat (${(file.size / 1024).toFixed(0)} kB)`;
		} catch (err) {
			error = `Gagal membaca file: ${err instanceof Error ? err.message : String(err)}`;
		} finally {
			input.value = '';
		}
	}
</script>

<div
	class="fixed inset-0 z-20 grid place-items-center bg-shadow/65 p-4 backdrop-blur-[2px]"
	role="dialog"
	aria-modal="true"
	aria-label="Export dan Import"
>
	<div class="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-edge bg-panel shadow-[0_24px_60px_-12px_color-mix(in_srgb,_var(--color-shadow)_67%,_transparent),0_0_0_1px_color-mix(in_srgb,_var(--color-wash)_3%,_transparent)]">
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span
				class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent"
				aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<path d="M12 3v12" /><path d="M7 8l5-5 5 5" /><path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">Export / Import</p>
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
		{#if flash}
			<p class="mx-4 mt-3 rounded-lg border border-success/30 bg-success-soft px-2.5 py-1.5 text-[11px] text-success" role="status">{flash}</p>
		{/if}

		<div class="min-h-0 flex-1 overflow-auto p-4">
			<div class="mb-4 rounded-lg border border-edge bg-panel-2/40 p-3">
				<p class="caption mb-2 uppercase">Export</p>
				<div class="flex flex-wrap items-center gap-2">
					<select
						class="field"
						bind:value={exportFormat}
					>
						<option value="json">JSON postmin</option>
						<option value="postman">Postman v2.1</option>
						<option value="insomnia">Insomnia</option>
						<option value="openapi">OpenAPI 3</option>
						<option value="yaml">YAML</option>
						<option value="folder">YAML per request</option>
						<option value="curl">cURL</option>
					</select>
					<button class="btn" onclick={previewExport}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" />
						</svg>
						Pratinjau
					</button>
					<button class="btn" onclick={downloadExport} disabled={!exportPreview}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" />
						</svg>
						Unduh
					</button>
				</div>
				{#if exportPreview}
					<pre class="mt-2.5 max-h-40 overflow-auto rounded-md border border-edge bg-bg p-2.5 font-mono text-[10.5px] leading-relaxed text-dim">{exportPreview.slice(0, 4000)}</pre>
				{/if}
			</div>

			<div class="rounded-lg border border-edge bg-panel-2/40 p-3">
				<p class="caption mb-2 uppercase">Import</p>
				<div class="mb-2.5 flex flex-wrap items-center gap-2">
					<select
						class="field"
						bind:value={importFormat}
						aria-label="Format import"
					>
						<option value="json">JSON (deteksi otomatis)</option>
						<option value="postman">Postman v2.1</option>
						<option value="insomnia">Insomnia</option>
						<option value="openapi">OpenAPI 3</option>
						<option value="har">HAR</option>
						<option value="curl">cURL</option>
					</select>
					<input
						class="field w-48"
						bind:value={importName}
						placeholder="Nama koleksi"
					/>
					<label class="btn cursor-pointer">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2Z" />
						</svg>
						Pilih file…
						<input
							type="file"
							accept=".json,.txt,application/json,text/plain"
							class="hidden"
							onchange={loadFile}
						/>
					</label>
				</div>
				<textarea
					class="field h-32 w-full resize-none font-mono text-[11px]"
					bind:value={importContent}
					placeholder={importFormat === 'curl'
						? "curl 'https://api.test/x' -H 'X-Test: 1'"
						: 'tempel JSON di sini, atau pilih file'}
					spellcheck="false"
					aria-label="Isi import"
				></textarea>
				<button class="btn btn-primary mt-2.5" onclick={doImport} disabled={busy || !importContent.trim()}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
						<path d="M12 3v12" /><path d="M7 8l5-5 5 5" /><path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" />
					</svg>
					Import
				</button>
			</div>
		</div>
	</div>
</div>
