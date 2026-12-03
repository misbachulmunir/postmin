<script lang="ts">
	import type { Auth } from '#lib/types';
	import AuthEditor from '#lib/components/AuthEditor.svelte';
	import VarInput from '#lib/components/VarInput.svelte';

	/**
	 * Header + auth untuk satu level rantai (koleksi atau folder). Isinya diwarisi semua
	 * request di bawahnya; tiap level bisa dimatikan tanpa menghapus isinya.
	 */
	let {
		title,
		subtitle,
		headers = $bindable(),
		auth = $bindable(),
		headersEnabled = $bindable(),
		authEnabled = $bindable(),
		onchange,
		onclose
	}: {
		title: string;
		subtitle?: string;
		headers: [string, string][];
		auth: Auth;
		headersEnabled: boolean;
		authEnabled: boolean;
		onchange: () => void;
		onclose: () => void;
	} = $props();

	function addHeader() {
		headers = [...headers, ['', '']];
		onchange();
	}
	function removeHeader(i: number) {
		headers = headers.filter((_, idx) => idx !== i);
		onchange();
	}
</script>

<div
	class="fixed inset-0 z-50 grid place-items-center bg-shadow/65 p-4 backdrop-blur-[2px]"
	role="dialog"
	aria-modal="true"
	aria-label="Header dan auth {title}"
>
	<div class="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-edge bg-panel shadow-[0_24px_60px_-12px_color-mix(in_srgb,_var(--color-shadow)_67%,_transparent),0_0_0_1px_color-mix(in_srgb,_var(--color-wash)_3%,_transparent)]">
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span
				class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent"
				aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<path d="M4 6h16M4 12h10M4 18h7" /><circle cx="18" cy="16" r="3" /><path d="M20.5 18.5L23 21" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">{title}</p>
				{#if subtitle}<p class="truncate text-[11px] text-dim">{subtitle}</p>{/if}
			</div>
			<button class="icon-btn ml-auto size-7" onclick={onclose} aria-label="Tutup" title="Tutup">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>

		<div class="min-h-0 flex-1 overflow-auto p-4">
			<!-- Header -->
			<div class="mb-5">
				<label class="mb-2 flex items-center gap-2 text-[12px] font-semibold">
					<input
						type="checkbox"
						class="size-3.5 accent-(--color-accent)"
						checked={headersEnabled}
						onchange={(e) => {
							headersEnabled = e.currentTarget.checked;
							onchange();
						}}
						aria-label="Aktifkan header {title}"
					/>
					Header
				</label>
				<p class="mb-2 text-[11px] text-dim">
					Dikirim ke semua request di bawah {title}. Request anak menang bila memakai nama yang sama,
					dan bisa mematikan header tertentu satu per satu.
				</p>
				{#if !headersEnabled}
					<p class="text-[11px] text-faint">
						Header {title} dimatikan: tidak ada yang diwarisi dari level ini.
					</p>
				{/if}
				{#each headers as h, i (i)}
					<div class="mb-1 flex items-center gap-1.5">
						<input
							class="field w-56"
							bind:value={headers[i][0]}
							onchange={onchange}
							placeholder="Header-Name"
							spellcheck="false"
							aria-label="Nama header warisan {i + 1}"
						/>
						<VarInput
							class="flex-1"
							bind:value={headers[i][1]}
							onchange={onchange}
							placeholder="value"
							label="Nilai header warisan {headers[i][0] || i + 1}"
						/>
						<button
							class="icon-btn flex-none"
							aria-label="Hapus header warisan {headers[i][0] || i + 1}"
							onclick={() => removeHeader(i)}>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
								<path d="M6 6l12 12M18 6L6 18" />
							</svg>
						</button>
					</div>
				{/each}
				<button class="btn mt-1.5" onclick={addHeader} aria-label="Tambah header">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
						<path d="M12 5v14M5 12h14" />
					</svg>
					<span class="truncate">Header</span>
				</button>
			</div>

			<!-- Auth -->
			<div class="border-t border-edge pt-4">
				<label class="mb-2 flex items-center gap-2 text-[12px] font-semibold">
					<input
						type="checkbox"
						class="size-3.5 accent-(--color-accent)"
						checked={authEnabled}
						onchange={(e) => {
							authEnabled = e.currentTarget.checked;
							onchange();
						}}
						aria-label="Aktifkan auth {title}"
					/>
					Auth
				</label>
				{#if authEnabled}
					<AuthEditor auth={auth} onchange={onchange} allowInherit={title !== 'Koleksi'} />
				{:else}
					<p class="text-[11px] text-faint">
						Auth {title} dimatikan: request yang inherit tidak mendapat auth dari level ini.
					</p>
				{/if}
			</div>
		</div>

		<div class="flex justify-end gap-2 border-t border-edge px-4 py-3">
			<button class="btn btn-primary" onclick={onclose}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
					<path d="M20 6 9 17l-5-5" />
				</svg>
				Selesai
			</button>
		</div>
	</div>
</div>
