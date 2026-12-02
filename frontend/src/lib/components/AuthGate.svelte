<script lang="ts">
	import { authApi } from '#lib/api';
	import { app, boot } from '#lib/state.svelte';

	let mode = $state<'login' | 'register'>('login');
	let email = $state('');
	let password = $state('');
	let showPass = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = null;
		try {
			const fn = mode === 'login' ? authApi.login : authApi.register;
			const me = await fn(email, password);
			app.user = me.user;
			await boot();
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			busy = false;
		}
	}
</script>

<div class="grid h-dvh place-items-center bg-bg px-4">
	<form
		class="w-full max-w-80 rounded-xl border border-edge bg-panel p-6 shadow-[0_24px_60px_-12px_color-mix(in_srgb,_var(--color-shadow)_67%,_transparent),0_0_0_1px_color-mix(in_srgb,_var(--color-wash)_3%,_transparent)]"
		onsubmit={submit}
	>
		<img
			src="/logo-512.png"
			alt=""
			class="mb-3 size-12 rounded-lg object-cover shadow-md ring-1 ring-edge"
			aria-hidden="true"
		/>
		<h1 class="mb-1 text-lg font-semibold tracking-tight">Postmin</h1>
		<p class="mb-4 text-[11.5px] text-dim">
			{mode === 'login' ? 'Masuk untuk menyinkronkan koleksi.' : 'Buat akun baru.'}
		</p>

		<label class="mb-2 block text-[11px] text-dim">
			Email
			<input
				class="field mt-1.5 block w-full"
				type="email"
				bind:value={email}
				required
				autocomplete="username"
			/>
		</label>
		<label class="mb-3 block text-[11px] text-dim">
			Password
			<span class="relative mt-1.5 block">
				<input
					class="field block w-full pr-9"
					type={showPass ? 'text' : 'password'}
					bind:value={password}
					required
					minlength="8"
					autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
				/>
				<button
					type="button"
					class="absolute inset-y-0 right-1.5 my-auto grid size-6 place-items-center rounded text-dim hover:text-ink focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
					aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
					aria-pressed={showPass}
					onclick={() => (showPass = !showPass)}
				>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
						{#if showPass}
							<path d="M3 3l18 18" />
							<path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.4 10 7-.3.8-1 2-2.1 3.2" />
							<path d="M6.6 6.6C4 8.2 2.4 10.6 2 12c1 2.6 5 7 10 7 1.8 0 3.5-.5 4.9-1.4" />
							<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
						{:else}
							<path d="M2 12c1-2.6 5-7 10-7s9 4.4 10 7c-1 2.6-5 7-10 7S3 14.6 2 12Z" />
							<circle cx="12" cy="12" r="3" />
						{/if}
					</svg>
				</button>
			</span>
			{#if mode === 'register'}
				<span class="text-[10px]">minimal 8 karakter</span>
			{/if}
		</label>

		{#if error}
			<p
				class="mb-3 rounded-lg border border-danger/30 bg-danger-soft px-2.5 py-1.5 text-[11px] text-danger"
				role="status">{error}</p
			>
		{/if}

		<button
			class="btn btn-primary w-full py-2"
			type="submit"
			disabled={busy}
		>
			{#if busy}
				<span class="size-3.5 animate-spin rounded-full border-2 border-on-primary/30 border-t-on-primary"></span>
			{:else if mode === 'login'}
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
					<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
				</svg>
			{:else}
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
					<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" />
				</svg>
			{/if}
			{mode === 'login' ? 'Masuk' : 'Daftar'}
		</button>

		<button
			class="mt-3 flex w-full items-center justify-center gap-1.5 text-[11.5px] text-dim transition-colors hover:text-ink"
			type="button"
			onclick={() => {
				mode = mode === 'login' ? 'register' : 'login';
				error = null;
			}}
		>
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
				{#if mode === 'login'}
					<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" />
				{:else}
					<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
				{/if}
			</svg>
			{mode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
		</button>
	</form>
</div>
