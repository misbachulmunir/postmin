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

<div class="fixed inset-0 z-20 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Bagikan">
	<div class="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-edge bg-panel shadow-[0_24px_60px_-12px_#000000aa]">
		<div class="flex items-center gap-2 border-b border-edge px-4 py-2.5">
			<span class="font-semibold">Bagikan</span>
			<span class="text-[11px] text-dim">{app.collection.name}</span>
			<button class="ml-auto text-dim hover:text-ink" onclick={onclose} aria-label="Tutup">×</button>
		</div>

		<div class="flex gap-1 border-b border-edge bg-panel/30 px-3 py-1">
			{#each [{ id: 'members', label: 'Anggota' }, { id: 'link', label: 'Link publik' }] as t (t.id)}
				<button class="tab {tab === t.id ? 'tab-on' : ''}" onclick={() => (tab = t.id as Tab)}>
					{t.label}
				</button>
			{/each}
		</div>

		{#if error}
			<p class="mx-4 mt-3 rounded-md border border-danger/30 bg-danger-soft px-2 py-1 text-[11px] text-danger">{error}</p>
		{/if}
		{#if flash}
			<p class="mx-4 mt-3 rounded-md border border-success/30 bg-success-soft px-2 py-1 text-[11px] text-success">{flash}</p>
		{/if}

		<div class="min-h-0 flex-1 overflow-auto p-4">
			{#if tab === 'members'}
				<ul class="mb-4 space-y-1">
					{#each members as m (m.user_id)}
						<li class="flex items-center gap-2 text-xs">
							<span class="flex-1 truncate">{m.email}</span>
							<span class="rounded bg-white/10 px-2 py-0.5 text-[10px]">{m.role}</span>
						</li>
					{:else}
						<li class="text-[11px] text-dim">Memuat…</li>
					{/each}
				</ul>

				{#if invites.length}
					<p class="mb-1 text-[11px] text-dim">Undangan menunggu</p>
					<ul class="mb-4 space-y-1">
						{#each invites as i (i.email)}
							<li class="flex items-center gap-2 text-xs text-dim">
								<span class="flex-1 truncate">{i.email}</span>
								<span>{i.role}</span>
								<span class="text-[10px]">kedaluwarsa {new Date(i.expires_at * 1000).toLocaleDateString('id-ID')}</span>
							</li>
						{/each}
					</ul>
				{/if}

				{#if isOwner}
					<div class="flex flex-wrap items-end gap-2 border-t border-edge pt-3">
						<label class="text-[11px] text-dim">
							Email
							<input
								class="mt-1 block w-56 rounded border border-edge bg-bg px-2 py-1 text-xs"
								bind:value={invEmail}
								type="email"
								placeholder="rekan@tim.dev"
							/>
						</label>
						<label class="text-[11px] text-dim">
							Role
							<select
								class="mt-1 block rounded border border-edge bg-bg px-2 py-1 text-xs"
								bind:value={invRole}
							>
								<option value="viewer">viewer (baca saja)</option>
								<option value="editor">editor (bisa ubah)</option>
							</select>
						</label>
						<button class="btn" onclick={invite} disabled={busy || !invEmail.trim()}>Undang</button>
					</div>
					{#if createdToken}
						<div class="mt-3 rounded border border-edge bg-bg p-2">
							<p class="mb-1 text-[11px] text-dim">
								Bagikan link ini ke yang diundang. Token hanya ditampilkan sekali.
							</p>
							<div class="flex gap-2">
								<code class="min-w-0 flex-1 truncate text-[11px]">{createdToken}</code>
								<button class="btn" onclick={() => copy(createdToken!)}>Copy</button>
							</div>
						</div>
					{/if}
				{:else}
					<p class="text-[11px] text-dim">Hanya owner yang bisa mengundang anggota.</p>
				{/if}
			{:else if tab === 'link'}
				<div class="flex flex-wrap items-end gap-2">
					<label class="text-[11px] text-dim">
						Kedaluwarsa (jam)
						<input
							class="mt-1 block w-24 rounded border border-edge bg-bg px-2 py-1 text-xs"
							type="number"
							min="1"
							max="8760"
							bind:value={linkHours}
						/>
					</label>
					<label class="text-[11px] text-dim">
						Password (opsional)
						<input
							class="mt-1 block w-48 rounded border border-edge bg-bg px-2 py-1 text-xs"
							type="password"
							bind:value={linkPassword}
							placeholder="kosongkan bila tidak perlu"
						/>
					</label>
					<button class="btn" onclick={makeLink} disabled={busy}>Buat link</button>
				</div>

				{#if createdLink}
					<div class="mt-3 rounded border border-edge bg-bg p-2">
						<p class="mb-1 text-[11px] text-dim">
							Link read-only{createdLink.has_password ? ' (butuh password)' : ''}. Secret tidak
							ikut: nilainya diganti placeholder.
						</p>
						<div class="flex gap-2">
							<code class="min-w-0 flex-1 truncate text-[11px]">{location.origin}{createdLink.url}</code>
							<button class="btn" onclick={() => copy(createdLink!.url)}>Copy</button>
							<a class="btn" href={createdLink.url} target="_blank" rel="noreferrer">Buka</a>
						</div>
					</div>
				{/if}
			{/if}
		</div>
	</div>
</div>
