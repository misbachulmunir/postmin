<script lang="ts">
	import { app, openCollection } from '#lib/state.svelte';
	import { versionApi } from '#lib/api';
	import type { VersionEntry } from '#lib/types';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let versions = $state<VersionEntry[]>([]);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let flash = $state<string | null>(null);

	/** Versi yang menunggu konfirmasi restore saat ada perubahan belum disimpan. */
	let pendingRestore = $state<number | null>(null);

	async function load() {
		if (!app.activeCollectionId) return;
		try {
			versions = (await versionApi.list(app.activeCollectionId)).versions;
			error = null;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}

	async function restore(v: number) {
		if (!app.activeCollectionId) return;
		// Restoring replaces the doc in the DB. Unsaved edits would be lost, so say so.
		if (app.dirty) {
			pendingRestore = v;
			return;
		}
		await doRestore(v);
	}

	async function doRestore(v: number) {
		busy = true;
		error = null;
		flash = null;
		try {
			const r = await versionApi.restore(app.activeCollectionId!, v);
			flash = `Versi ${v} dipulihkan sebagai versi ${r.version}`;
			await openCollection(app.activeCollectionId!);
			await load();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	function fmt(unix: number) {
		return new Date(unix * 1000).toLocaleString('id-ID');
	}

	function kb(n: number) {
		return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} kB`;
	}

	$effect(() => {
		load();
	});
</script>

<div
	class="fixed inset-0 z-50 grid place-items-center bg-shadow/65 p-4 backdrop-blur-[2px]"
	role="dialog"
	aria-modal="true"
	aria-label="Riwayat versi"
>
	<div class="flex max-h-[80vh] w-full max-w-xl flex-col rounded-xl border border-edge bg-panel shadow-[0_24px_60px_-12px_color-mix(in_srgb,_var(--color-shadow)_67%,_transparent),0_0_0_1px_color-mix(in_srgb,_var(--color-wash)_3%,_transparent)]">
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span
				class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent"
				aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 3" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">Riwayat versi</p>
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
			{#if !app.activeCollectionId}
				<p class="text-[11px] text-dim">Simpan koleksi dulu: riwayat hanya ada untuk koleksi tersimpan.</p>
			{:else if versions.length === 0}
				<p class="text-[11px] text-dim">
					Belum ada versi lama. Setiap simpan menyimpan snapshot versi sebelumnya, jadi ubah lalu
					simpan sekali untuk melihatnya di sini.
				</p>
			{:else}
				<ul class="space-y-1">
					{#each versions as v (v.id)}
						<li class="flex items-center gap-2 rounded-lg border border-edge/70 bg-panel-2/50 px-2.5 py-1.5 text-xs transition-colors hover:border-edge">
							<span class="rounded-md bg-panel-3 px-1.5 py-0.5 font-mono font-bold text-accent">v{v.version}</span>
							<span class="min-w-0 flex-1 truncate text-dim">
								{fmt(v.created_at)}{v.author ? ` · ${v.author}` : ''}
							</span>
							<span class="text-[10px] tabular-nums text-faint">{kb(v.size)}</span>
							<button class="btn" onclick={() => restore(v.version)} disabled={busy}>
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
									<path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" />
								</svg>
								Pulihkan
							</button>
						</li>
					{/each}
				</ul>
				<p class="mt-3 text-[11px] text-dim">
					Memulihkan membuat versi baru (bukan menimpa), jadi restore pun bisa dibatalkan dengan
					memulihkan versi sesudahnya.
				</p>
			{/if}
		</div>
	</div>
</div>

{#if pendingRestore !== null}
	<ConfirmDialog
		title="Lanjut restore?"
		message="Ada perubahan belum disimpan yang akan hilang."
		detail="Simpan dulu jika perubahan masih diperlukan."
		confirmLabel="Lanjut restore"
		onconfirm={() => {
			const v = pendingRestore;
			pendingRestore = null;
			void doRestore(v!);
		}}
		oncancel={() => (pendingRestore = null)}
	/>
{/if}
