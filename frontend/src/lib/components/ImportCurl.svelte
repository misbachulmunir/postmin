<script lang="ts">
	import { dataApi } from '#lib/api';
	import { importRequest } from '#lib/state.svelte';

	let { onclose, onopened }: { onclose: () => void; onopened?: () => void } = $props();

	let input = $state('');
	let name = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit() {
		if (!input.trim() || busy) return;
		busy = true;
		error = null;
		try {
			const parsed = await dataApi.parseCurl(input, name.trim() || undefined);
			importRequest(parsed);
			onopened?.();
			onclose();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') onclose();
	}}
/>

<div
	class="fixed inset-0 z-50 grid place-items-center bg-shadow/65 p-4 backdrop-blur-[2px]"
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onclose();
	}}
>
	<div
		class="flex w-full max-w-xl flex-col rounded-xl border border-edge bg-panel shadow-2xl"
		role="dialog"
		aria-modal="true"
		aria-label="Import cURL"
	>
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent" aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<path d="M4 7V5a2 2 0 0 1 2-2h2M20 7V5a2 2 0 0 0-2-2h-2M4 17v2a2 2 0 0 0 2 2h2M20 17v2a2 2 0 0 1-2 2h-2" />
					<path d="m9 12 2 2 4-4" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">Import cURL</p>
				<p class="truncate text-[11px] text-dim">Tempel perintah curl, lalu buka sebagai tab baru</p>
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

		<div class="p-4">
			<textarea
				class="field h-40 w-full resize-none font-mono text-[11px]"
				bind:value={input}
				placeholder={"curl 'https://api.test/x' -X POST \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"a\":1}'"}
				spellcheck="false"
				aria-label="Perintah cURL"
			></textarea>
			<input
				class="field mt-2 w-full"
				bind:value={name}
				maxlength="100"
				placeholder="Nama request (opsional)"
				aria-label="Nama request"
			/>
		</div>

		<div class="flex items-center gap-2 border-t border-edge px-4 py-3">
			<p class="min-w-0 flex-1 text-[10.5px] text-faint">
				Flag yang dikenali: -X, -H, -d/--data, -u, -b. Sisanya diabaikan.
			</p>
			<button class="btn" onclick={onclose}>Batal</button>
			<button class="btn btn-primary" onclick={submit} disabled={busy || !input.trim()}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
					<path d="M12 3v12" /><path d="M7 8l5-5 5 5" /><path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" />
				</svg>
				{busy ? 'Membaca…' : 'Buka sebagai tab'}
			</button>
		</div>
	</div>
</div>
