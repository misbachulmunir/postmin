<script lang="ts">
	import { settings, saveSettings, resetSettings, clampTimeout } from '#lib/settings.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let timeout = $state(settings.timeoutMs);
	let followRedirects = $state(settings.followRedirects);
	let verifyTls = $state(settings.verifyTls);

	function apply() {
		saveSettings({ timeoutMs: timeout, followRedirects, verifyTls });
		onclose();
	}

	const SHORTCUTS: { keys: string; what: string }[] = [
		{ keys: '⌘/Ctrl + Enter', what: 'Kirim request aktif' },
		{ keys: '⌘/Ctrl + S', what: 'Simpan koleksi' },
		{ keys: '⌘/Ctrl + K', what: 'Cari request di panel kiri' },
		{ keys: '⌘/Ctrl + Space', what: 'Sisipkan variabel di input' },
		{ keys: 'Esc', what: 'Tutup dialog' }
	];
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
		class="w-full max-w-md rounded-xl border border-edge bg-panel shadow-2xl"
		role="dialog"
		aria-modal="true"
		aria-label="Setelan"
	>
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent" aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<circle cx="12" cy="12" r="3" />
					<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h.1a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">Setelan</p>
				<p class="truncate text-[11px] text-dim">Berlaku untuk semua request di perangkat ini</p>
			</div>
			<button class="icon-btn ml-auto size-7" onclick={onclose} aria-label="Tutup" title="Tutup">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>

		<div class="space-y-3 p-4">
			<label class="block text-[11px] text-dim">
				Timeout (ms)
				<input
					class="field mt-1 block w-full"
					type="number"
					min="1000"
					max="120000"
					step="1000"
					bind:value={timeout}
					onblur={() => (timeout = clampTimeout(timeout))}
					aria-label="Timeout"
				/>
				<span class="mt-1 block text-[10.5px] text-faint">1.000 sampai 120.000 ms.</span>
			</label>

			<label class="flex items-center gap-2 text-[11.5px]">
				<input type="checkbox" bind:checked={followRedirects} />
				Ikuti redirect (3xx)
			</label>
			<label class="flex items-center gap-2 text-[11.5px]">
				<input type="checkbox" bind:checked={verifyTls} />
				Verifikasi sertifikat TLS
			</label>
			{#if !verifyTls}
				<p class="rounded-md border border-warn/30 bg-warn-soft px-2 py-1 text-[10.5px] text-warn" role="status">
					Verifikasi TLS dimatikan: response bisa dipalsukan pihak di tengah. Hanya untuk host uji.
				</p>
			{/if}

			<div class="rounded-lg border border-edge bg-panel-2/40 p-2.5">
				<p class="caption mb-1.5 uppercase">Pintasan</p>
				<dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
					{#each SHORTCUTS as s (s.keys)}
						<dt class="whitespace-nowrap font-mono text-[10.5px] text-dim">{s.keys}</dt>
						<dd class="min-w-0 text-ink/80">{s.what}</dd>
					{/each}
				</dl>
			</div>
		</div>

		<div class="flex items-center gap-2 border-t border-edge px-4 py-3">
			<button class="btn min-w-0" onclick={resetSettings}>Kembalikan default</button>
			<span class="flex-1"></span>
			<button class="btn" onclick={onclose}>Batal</button>
			<button class="btn btn-primary" onclick={apply}>Simpan</button>
		</div>
	</div>
</div>
