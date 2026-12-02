<script lang="ts">
	import { shareApi } from '#lib/api';
	import { app, boot } from '#lib/state.svelte';
	import AuthGate from '#lib/components/AuthGate.svelte';

	/**
	 * Halaman undangan: `/invite/<token>`.
	 *
	 * Endpoint menerima token hanya untuk user yang sudah login, jadi halaman ini menahan
	 * tamu di AuthGate dulu, lalu menerima undangan otomatis begitu `app.user` terisi.
	 * Token tinggal di URL supaya bisa dibuka dari chat/email tanpa perlu disalin ulang.
	 */
	const token = $derived(
		typeof window === 'undefined' ? '' : location.pathname.replace(/^\/invite\//, '').split('/')[0]
	);

	let status = $state<'idle' | 'busy' | 'done' | 'error'>('idle');
	let message = $state<string | null>(null);

	async function accept() {
		if (!token || status === 'busy' || status === 'done') return;
		status = 'busy';
		try {
			const r = await shareApi.acceptInvite(token);
			// Muat ulang workspace supaya yang baru diundang langsung melihat workspace tim.
			app.wsId = r.workspace_id;
			await boot();
			status = 'done';
			message = `Kamu masuk ke workspace sebagai ${r.role}.`;
		} catch (e) {
			status = 'error';
			message = e instanceof Error ? e.message : String(e);
		}
	}

	// Coba terima sekali setiap kali user tersedia (setelah login/daftar).
	$effect(() => {
		if (app.user && status === 'idle' && token) void accept();
	});
</script>

{#if !app.user}
	<div class="grid min-h-dvh grid-rows-[auto_1fr]">
		<p class="border-b border-edge bg-panel px-4 py-2 text-center text-[11px] text-dim">
			Kamu diundang ke workspace. Masuk atau daftar dengan email yang diundang dulu.
		</p>
		<AuthGate />
	</div>
{:else}
	<div class="grid min-h-dvh place-items-center px-4">
		<div class="w-full max-w-sm rounded-xl border border-edge bg-panel p-6 text-center shadow-2xl">
			<h1 class="mb-1 text-lg font-semibold tracking-tight">Undangan</h1>
			{#if status === 'done'}
				<p class="mb-4 text-[12px] text-success">{message}</p>
				<a class="btn btn-primary" href="/">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
						<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
					</svg>
					Buka workspace
				</a>
			{:else if status === 'error'}
				<p class="mb-4 text-[12px] text-danger" role="alert">{message}</p>
				<a class="btn" href="/">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
						<path d="M19 12H5M12 19l-7-7 7-7" />
					</svg>
					Kembali
				</a>
			{:else}
				<p class="mb-2 text-[12px] text-dim">Menerima undangan…</p>
				<button class="btn" onclick={accept}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
						<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
					</svg>
					Coba lagi
				</button>
			{/if}
		</div>
	</div>
{/if}
