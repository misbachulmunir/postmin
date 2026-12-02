<script lang="ts">
	import { app } from '#lib/state.svelte';
	import { shareApi, type Member, type PendingInvite } from '#lib/api';

	let { onclose }: { onclose: () => void } = $props();

	type Tab = 'members' | 'link';
	let tab = $state<Tab>('members');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let flash = $state<string | null>(null);

	// --- anggota
	let members = $state<Member[]>([]);
	let invites = $state<PendingInvite[]>([]);
	let invEmail = $state('');
	let invRole = $state('viewer');
	let createdToken = $state<string | null>(null);

	// --- link publik
	let linkHours = $state(24);
	let linkPassword = $state('');
	let createdLink = $state<{ url: string; has_password: boolean } | null>(null);

	const isOwner = $derived(app.workspaces.find((w) => w.id === app.wsId)?.role === 'owner');

	async function loadMembers() {
		if (!app.wsId) return;
		try {
			const r = await shareApi.members(app.wsId);
			members = r.members;
			invites = r.invites;
			error = null;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}

	async function invite() {
		if (!app.wsId || !invEmail.trim()) return;
		busy = true;
		error = null;
		createdToken = null;
		try {
			const r = await shareApi.invite(app.wsId, invEmail.trim(), invRole);
			createdToken = r.accept_url;
			invEmail = '';
			await loadMembers();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	async function makeLink() {
		if (!app.activeCollectionId) {
			error = 'Simpan koleksi dulu sebelum membuat link publik.';
			return;
		}
		busy = true;
		error = null;
		createdLink = null;
		try {
			const r = await shareApi.createLink(app.activeCollectionId, linkHours, linkPassword);
			createdLink = { url: r.url, has_password: r.has_password };
			linkPassword = '';
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	async function copy(text: string) {
		await navigator.clipboard.writeText(text.startsWith('/') ? location.origin + text : text);
		flash = 'Disalin ke clipboard';
	}

	$effect(() => {
		loadMembers();
	});
</script>

<div
	class="fixed inset-0 z-20 grid place-items-center bg-shadow/65 p-4 backdrop-blur-[2px]"
	role="dialog"
	aria-modal="true"
	aria-label="Bagikan"
>
	<div
		class="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-edge bg-panel shadow-[0_24px_60px_-12px_color-mix(in_srgb,_var(--color-shadow)_67%,_transparent),0_0_0_1px_color-mix(in_srgb,_var(--color-wash)_3%,_transparent)]"
	>
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span
				class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent"
				aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
					<path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">Bagikan</p>
				<p class="truncate text-[11px] text-dim">{app.collection.name}</p>
			</div>
			<button
				class="icon-btn ml-auto size-7"
				onclick={onclose}
				aria-label="Tutup"
				title="Tutup">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>

		<div class="flex gap-1 border-b border-edge bg-panel/30 px-3 py-1.5">
			{#each [{ id: 'members', label: 'Anggota' }, { id: 'link', label: 'Link publik' }] as t (t.id)}
				<button class="tab {tab === t.id ? 'tab-on' : ''}" onclick={() => (tab = t.id as Tab)}>
					{t.label}
				</button>
			{/each}
		</div>

		{#if error}
			<p class="mx-4 mt-3 rounded-lg border border-danger/30 bg-danger-soft px-2.5 py-1.5 text-[11px] text-danger" role="status">{error}</p>
		{/if}
		{#if flash}
			<p class="mx-4 mt-3 rounded-lg border border-success/30 bg-success-soft px-2.5 py-1.5 text-[11px] text-success" role="status">{flash}</p>
		{/if}

		<div class="min-h-0 flex-1 overflow-auto p-4">
			{#if tab === 'members'}
				<ul class="mb-4 space-y-1">
					{#each members as m (m.user_id)}
						<li class="flex items-center gap-2 rounded-lg border border-edge/60 bg-panel-2/50 px-2.5 py-1.5 text-xs transition-colors hover:border-edge">
							<span
								class="grid size-6 flex-none place-items-center rounded-full bg-panel-3 text-[10px] font-semibold uppercase text-dim"
								aria-hidden="true">{m.email.slice(0, 1)}</span
							>
							<span class="min-w-0 flex-1 truncate">{m.email}</span>
							<span
								class="rounded-full border px-2 py-0.5 text-[10px] {m.role === 'owner'
									? 'border-accent/30 bg-accent-soft text-accent'
									: 'border-edge bg-panel-2 text-dim'}">{m.role}</span
							>
						</li>
					{:else}
						<li class="text-[11px] text-dim">Memuat…</li>
					{/each}
				</ul>

				{#if invites.length}
					<p class="caption mb-1 uppercase">Undangan menunggu</p>
					<ul class="mb-4 space-y-1">
						{#each invites as i (i.email)}
							<li class="flex items-center gap-2 rounded-lg border border-dashed border-edge/70 px-2.5 py-1.5 text-xs text-dim">
								<span class="min-w-0 flex-1 truncate">{i.email}</span>
								<span class="rounded-full border border-edge bg-panel-2 px-2 py-0.5 text-[10px]">{i.role}</span>
								<span class="text-[10px] text-faint">kedaluwarsa {new Date(i.expires_at * 1000).toLocaleDateString('id-ID')}</span>
							</li>
						{/each}
					</ul>
				{/if}

				{#if isOwner}
					<div class="flex flex-wrap items-end gap-2 rounded-lg border border-edge bg-panel-2/40 p-3">
						<label class="text-[11px] text-dim">
							Email
							<input
								class="field mt-1.5 block w-56"
								bind:value={invEmail}
								type="email"
								placeholder="rekan@tim.dev"
							/>
						</label>
						<label class="text-[11px] text-dim">
							Role
							<select
								class="field mt-1.5 block"
								bind:value={invRole}
							>
								<option value="viewer">viewer (baca saja)</option>
								<option value="editor">editor (bisa ubah)</option>
							</select>
						</label>
						<button class="btn btn-primary" onclick={invite} disabled={busy || !invEmail.trim()}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7" />
						</svg>
						Undang
					</button>
					</div>
					{#if createdToken}
						<div class="mt-3 rounded-lg border border-accent/30 bg-accent-soft p-2.5">
							<p class="mb-1.5 text-[11px] text-dim">
								Bagikan link ini ke yang diundang. Token hanya ditampilkan sekali.
							</p>
							<div class="flex gap-2">
								<code class="min-w-0 flex-1 truncate rounded-md bg-bg px-2 py-1.5 text-[11px] text-accent">{createdToken}</code>
								<button class="btn" onclick={() => copy(createdToken!)}>
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
										<rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
									</svg>
									Copy
								</button>
							</div>
						</div>
					{/if}
				{:else}
					<p class="text-[11px] text-dim">Hanya owner yang bisa mengundang anggota.</p>
				{/if}
			{:else if tab === 'link'}
				<div class="flex flex-wrap items-end gap-2 rounded-lg border border-edge bg-panel-2/40 p-3">
					<label class="text-[11px] text-dim">
						Kedaluwarsa (jam)
						<input
							class="field mt-1.5 block w-24"
							type="number"
							min="1"
							max="8760"
							bind:value={linkHours}
						/>
					</label>
					<label class="text-[11px] text-dim">
						Password (opsional)
						<input
							class="field mt-1.5 block w-48"
							type="password"
							bind:value={linkPassword}
							placeholder="kosongkan bila tidak perlu"
						/>
					</label>
					<button class="btn btn-primary" onclick={makeLink} disabled={busy}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
						</svg>
						Buat link
					</button>
				</div>

				{#if createdLink}
					<div class="mt-3 rounded-lg border border-success/30 bg-success-soft p-2.5">
						<p class="mb-1.5 text-[11px] text-dim">
							Link read-only{createdLink.has_password ? ' (butuh password)' : ''}. Secret tidak
							ikut: nilainya diganti placeholder.
						</p>
						<div class="flex gap-2">
							<code class="min-w-0 flex-1 truncate rounded-md bg-bg px-2 py-1.5 text-[11px] text-success">{location.origin}{createdLink.url}</code>
							<button class="btn" onclick={() => copy(createdLink!.url)}>
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
									<rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
								</svg>
								Copy
							</button>
							<a class="btn" href={createdLink.url} target="_blank" rel="noreferrer">
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
									<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
								</svg>
								Buka
							</a>
						</div>
					</div>
				{/if}
			{/if}
		</div>
	</div>
</div>
