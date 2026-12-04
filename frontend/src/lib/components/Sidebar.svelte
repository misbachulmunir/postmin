<script lang="ts">
	import {
		app,
		activeEnv,
		activeRequest,
		addFolder,
		addRequest,
		createCollection,
		deleteCollection,
		deleteFolderLocal,
		deleteRequestLocal,
		deleteRequestsLocal,
		duplicateRequest,
		loadWorkspaces,
		logout,
		moveRequest,
		moveRequests,
		openCollection,
		persist,
		renameCollection,
		renameFolder,
		renameRequest,
		saveCollection,
		toggleTheme,
		getTheme
	} from '#lib/state.svelte';
	import { dataApi } from '#lib/api';
	import { toCurl } from '#lib/curl';
	import { chainFor, resolveInherited } from '#lib/scope';
	import type { Folder, HistoryEntry, Method, ReqDef } from '#lib/types';
	import Tree from '#lib/components/Tree.svelte';
	import EnvEditor from '#lib/components/EnvEditor.svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import PromptDialog from '#lib/components/PromptDialog.svelte';
	import ScopeDialog from '#lib/components/ScopeDialog.svelte';
	import MergeDialog from '#lib/components/MergeDialog.svelte';

	let {
		onopen,
		onshare,
		ontransfer,
		onrun,
		onhistory,
		onsettings,
		onclose,
		width = 288
	}: {
		onopen: (r: ReqDef) => void;
		onshare: () => void;
		ontransfer: () => void;
		onrun: () => void;
		onhistory: () => void;
		onsettings: () => void;
		/** Tutup drawer di layar kecil. */
		onclose?: () => void;
		/** Lebar dalam px; pemilik halaman yang mengatur lewat splitter. */
		width?: number;
	} = $props();

	let history = $state<HistoryEntry[]>([]);
	let loadingHistory = $state(false);

	/**
	 * One pending destructive action at a time. Building the prompt here keeps the wording
	 * (and the item name) next to the code that knows what will be lost.
	 */
	type Pending = {
		title: string;
		message: string;
		detail?: string;
		confirmLabel: string;
		run: () => Promise<void> | void;
	};
	let pending = $state<Pending | null>(null);

	/** Non-destructive prompt: creating a collection never needs an "are you sure". */
	let creating = $state(false);

	/** Logout dikonfirmasi lewat ConfirmDialog, bukan `window.confirm`. */
	let confirmingLogout = $state(false);

	async function submitCreate(name: string) {
		creating = false;
		await createCollection(name);
	}

	let merging = $state(false);
	let renamingCollection = $state(false);

	/** Setelan header/auth satu level: `null` = koleksi, array = path folder. */
	let scopePath = $state<string[] | null | undefined>(undefined);

	const scopeTarget = $derived.by(() => {
		if (scopePath === undefined) return null;
		if (scopePath === null) {
			return { level: app.collection, title: 'Koleksi', subtitle: app.collection.name };
		}
		let folders = app.collection.folders;
		let found: Folder | null = null;
		for (const name of scopePath) {
			found = folders.find((x) => x.name === name) ?? null;
			if (!found) return null;
			folders = found.folders;
		}
		return found
			? { level: found, title: 'Folder', subtitle: scopePath.join(' / ') }
			: null;
	});

	/** Setelan yang diwarisi request aktif, untuk ditampilkan di tab Headers. */
	async function saveScope() {
		await saveCollection();
	}

	async function refreshHistory() {
		if (!app.wsId) return;
		loadingHistory = true;
		try {
			history = (await dataApi.history(app.wsId)).history;
		} catch {
			history = [];
		} finally {
			loadingHistory = false;
		}
	}

	function fmtTime(unix: number) {
		return new Date(unix * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
	}

	async function switchWorkspace(id: number) {
		app.wsId = id;
		await loadWorkspaces();
	}

	/**
	 * Delete = remove locally, then persist. The endpoint is the source of truth, but a
	 * failed save leaves the tree correct and shows the error, instead of silently
	 * resurrecting the request on reload.
	 */
	function removeRequest(r: ReqDef, path: string[]) {
		pending = {
			title: 'Hapus request?',
			message: `"${r.name}" akan dihapus dari koleksi.`,
			detail: path.length ? `Folder: ${path.join(' / ')}` : 'Berada di akar koleksi.',
			confirmLabel: 'Hapus request',
			run: async () => {
				deleteRequestLocal(r, path);
				await saveCollection();
			}
		};
	}

	function removeFolder(name: string, path: string[], count: number) {
		pending = {
			title: 'Hapus folder?',
			message: `Folder "${name}" beserta ${count} request di dalamnya akan dihapus.`,
			detail: path.length ? `Lokasi: ${path.join(' / ')}` : 'Berada di akar koleksi.',
			confirmLabel: `Hapus ${count} request`,
			run: async () => {
				deleteFolderLocal(name, path);
				await saveCollection();
			}
		};
	}

	function removeCollection() {
		const name = app.collection.name;
		const requests =
			app.collection.requests.length +
			app.collection.folders.reduce((n, f) => n + countIn(f), 0);
		pending = {
			title: 'Hapus koleksi?',
			message: `"${name}" (${requests} request) akan dihapus permanen.`,
			detail: 'Riwayat versi dan link publik koleksi ini ikut hilang.',
			confirmLabel: 'Hapus koleksi',
			run: async () => {
				await deleteCollection();
			}
		};
	}

	function countIn(f: { requests: unknown[]; folders: unknown[] }): number {
		return (
			f.requests.length +
			(f.folders as { requests: unknown[]; folders: unknown[] }[]).reduce(
				(n, sub) => n + countIn(sub),
				0
			)
		);
	}

	// Folder/pindah = perubahan struktur koleksi. Simpan langsung, sama seperti hapus:
	// kalau simpan gagal, tree tetap benar dan errornya tampil di app.error.
	async function createFolder(path: string[]) {
		if (addFolder(path)) await saveCollection();
	}
	async function commitRename(folder: Folder, path: string[], name: string) {
		renameFolder(folder, path, name);
		await saveCollection();
	}
	async function move(r: ReqDef, from: string[], to: string[]) {
		moveRequest(r, from, to);
		await saveCollection();
	}

	/** Aksi massal dari seleksi di tree: ubah dulu di memori, lalu simpan sekali. */
	async function moveMany(items: { r: ReqDef; path: string[] }[], to: string[]) {
		if (moveRequests(items, to)) await saveCollection();
	}

	function removeMany(items: { r: ReqDef; path: string[] }[]) {
		pending = {
			title: 'Hapus request terpilih?',
			message: `${items.length} request akan dihapus dari koleksi.`,
			detail: items
				.slice(0, 5)
				.map((x) => x.r.name)
				.join(', ') + (items.length > 5 ? ', …' : ''),
			confirmLabel: `Hapus ${items.length} request`,
			run: async () => {
				deleteRequestsLocal(items);
				await saveCollection();
			}
		};
	}

	/** Sama seperti rename folder: ubah dulu, lalu simpan; gagal simpan tetap menampilkan error. */
	async function renameReq(r: ReqDef, _path: string[], name: string) {
		if (renameRequest(r, name)) await saveCollection();
	}
	async function duplicate(r: ReqDef, path: string[]) {
		if (duplicateRequest(r, path)) await saveCollection();
	}
	/**
	 * cURL yang dikirim sama persis dengan tombol Send: variabel environment sudah diganti,
	 * header/auth warisan digabung, dan header yang di-uncheck di request ini dibuang.
	 */
	function curlFor(r: ReqDef): string {
		const inherited = resolveInherited(chainFor(app.collection, r.id));
		return toCurl(r, activeEnv().vars, {
			headers: inherited.headers
				.filter(
					(h) =>
						!(r.disabled_headers ?? []).some(
							(d) => d.trim().toLowerCase() === h.name.trim().toLowerCase()
						)
				)
				.map((h) => ({ name: h.name, value: h.value })),
			auth: inherited.auth.auth,
			disabled: r.disabled_headers
		});
	}
	/**
	 * History menyimpan method + URL, bukan definisi request. Mengisi tab aktif (atau tab
	 * baru kalau belum ada) dengan URL itu memungkinkan kirim ulang tanpa mengetik lagi.
	 */
	function fillFromHistory(h: HistoryEntry) {
		let target = activeRequest();
		if (!target) {
			addRequest();
			target = activeRequest();
			if (!target) return;
		}
		target.method = h.method as Method;
		target.url = h.url;
		persist(target);
		app.sidebar = 'collection';
		onopen(target);
	}

	const TABS = [
		{ id: 'collection', label: 'Koleksi' },
		{ id: 'history', label: 'History' },
		{ id: 'env', label: 'Env' }
	] as const;

	function pickTab(id: (typeof TABS)[number]['id']) {
		app.sidebar = id;
		if (id === 'history') refreshHistory();
	}

	const theme = $derived(getTheme());

	// Di bawah 240px, tombol aksi jadi ikon saja: tiga label + ikon tidak muat tanpa
	// memotong teks, dan title tetap menjelaskan fungsi tombolnya.
	const compact = $derived(width < 240);

	const requestCount = $derived(
		app.collection.requests.length + app.collection.folders.reduce((n, f) => n + countIn(f), 0)
	);
</script>

<aside
	class="flex flex-none flex-col border-r border-edge bg-sidebar"
	style="width: min({width}px, 100vw)"
	aria-label="Panel koleksi"
>
	<!-- Header: brand + workspace. Two stacked rows, never wrapping into the tree below. -->
	<header class="flex flex-col gap-2.5 border-b border-edge px-3 py-3">
		<div class="flex items-center gap-2">
			<img
				src="/logo.png"
				alt=""
				class="size-7 flex-none rounded-lg object-cover shadow-md ring-1 ring-edge"
				aria-hidden="true"
			/>
			<span class="text-[15px] font-semibold tracking-tight">postmin</span>
			<span class="ml-auto flex items-center gap-1">
				<button
					class="icon-btn"
					title={theme === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap'}
					aria-label={theme === 'dark' ? 'Tema terang' : 'Tema gelap'}
					onclick={toggleTheme}
					>
						{#if theme === 'dark'}
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
							<circle cx="12" cy="12" r="4" />
							<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
						</svg>
					{:else}
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
						</svg>
					{/if}
				</button>
				<button
					class="icon-btn"
					title="Timeout, redirect, TLS, dan pintasan"
					aria-label="Setelan"
					onclick={onsettings}
				>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
						<circle cx="12" cy="12" r="3" />
						<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h.1a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
					</svg>
				</button>
				{#if app.user}
					<button
						class="icon-btn"
						title="Keluar dari {app.user.email}"
						aria-label="Keluar"
						onclick={() => (confirmingLogout = true)}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
							<path d="M12 2v10" />
							<path d="M18.4 6.6a9 9 0 1 1-12.8 0" />
						</svg>
					</button>
				{/if}
				{#if onclose}
					<button class="icon-btn md:hidden" aria-label="Tutup panel" onclick={onclose}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
							<path d="M6 6l12 12M18 6L6 18" />
						</svg>
					</button>
				{/if}
			</span>
		</div>

		{#if app.user}
				<!-- Selector workspace penuh satu baris, tombol aksi di baris sendiri. Kalau
				     ketiganya dibiarkan diam di lebarnya, total 290px dan menimpa editor. -->
				<select
					class="field w-full py-1.5 pl-2.5 pr-2 text-[11.5px]"
					value={app.wsId ?? ''}
					onchange={(e) => switchWorkspace(Number(e.currentTarget.value))}
					aria-label="Workspace"
				>
					{#each app.workspaces as w (w.id)}
						<!-- `personal` milik pembuatnya, bukan penonton: bagi anggota lain yang
						     informatif adalah role-nya, bukan label "pribadi". -->
						<option value={w.id}>
							{w.name}{w.role === 'owner' ? (w.personal ? ' (pribadi)' : '') : ` · ${w.role}`}
						</option>
					{/each}
				</select>

				<div class="grid grid-cols-3 gap-1">
					<button
						class="btn btn-primary min-w-0 px-1.5 {app.dirty || !app.activeCollectionId
							? 'ring-1 ring-accent/50'
							: ''}"
						onclick={saveCollection}
						title="Simpan koleksi ke server (⌘S)"
						aria-label="Simpan"
						disabled={!app.dirty && !!app.activeCollectionId}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
							<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
							<path d="M17 21v-8H7v8M7 3v5h8" />
						</svg>
						{#if !compact}<span class="truncate">Simpan</span>{/if}
					</button>
					<button class="btn min-w-0 px-1.5" onclick={onshare} title="Bagikan koleksi" aria-label="Bagikan">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
							<circle cx="18" cy="5" r="3" />
							<circle cx="6" cy="12" r="3" />
							<circle cx="18" cy="19" r="3" />
							<path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
						</svg>
						{#if !compact}<span class="truncate">Bagikan</span>{/if}
					</button>
					<button class="btn min-w-0 px-1.5" onclick={ontransfer} title="Export / Import koleksi" aria-label="Export">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
							<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
							<path d="m7 10 5 5 5-5M12 15V3" />
						</svg>
						{#if !compact}<span class="truncate">Export</span>{/if}
					</button>
				</div>

				<div class="grid grid-cols-3 gap-1">
					<button class="btn min-w-0 px-1.5" onclick={onrun} title="Jalankan semua request koleksi ini" aria-label="Jalankan">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
							<path d="m6 4 14 8-14 8V4Z" />
						</svg>
						{#if !compact}<span class="truncate">Jalankan</span>{/if}
					</button>
					<button class="btn min-w-0 px-1.5" onclick={onhistory} title="Riwayat versi koleksi" aria-label="Versi">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
							<path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
							<path d="M3 3v5h5M12 7v5l3 3" />
						</svg>
						{#if !compact}<span class="truncate">Versi</span>{/if}
					</button>
					<button
						class="btn btn-danger min-w-0 px-1.5"
						onclick={removeCollection}
						title="Hapus koleksi ini beserta riwayat versinya"
						aria-label="Hapus"
						disabled={!app.activeCollectionId}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
							<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
						</svg>
						{#if !compact}<span class="truncate">Hapus</span>{/if}
					</button>
				</div>
			{/if}

		{#if app.error}
			<p
				class="rounded-lg border border-danger/30 bg-danger-soft px-2.5 py-1.5 text-[11px] text-danger"
				role="status"
			>
				{app.error}
			</p>
		{/if}
	</header>

		<!-- Section tabs -->
		<div class="flex gap-1 border-b border-edge bg-panel/30 px-2 py-1.5" role="group" aria-label="Bagian sidebar">
			{#each TABS as t (t.id)}
				<button
					class="tab flex-1 {app.sidebar === t.id ? 'tab-on' : ''}"
					aria-current={app.sidebar === t.id ? 'page' : undefined}
					onclick={() => pickTab(t.id)}
				>
					{t.label}
				</button>
			{/each}
		</div>

	<!-- Kolom flex: panel Koleksi punya header sendiri di atas <Tree>, jadi tree harus
	     mendapat sisa tinggi (flex-1) alih-alih 100% container yang membuat dasarnya
	     terpotong oleh root yang `overflow-hidden`. -->
	<div class="flex min-h-0 flex-1 flex-col">
		{#if app.sidebar === 'collection'}
			<div class="flex flex-col gap-1.5 px-3 pb-1.5 pt-2.5">
				<div class="flex min-w-0 items-center gap-1.5">
					<button
						class="caption min-w-0 flex-1 truncate rounded px-1 text-left uppercase hover:bg-wash/5 hover:text-ink focus:text-ink"
						title="Ganti nama koleksi"
						aria-label="Ganti nama koleksi"
						onclick={() => (renamingCollection = true)}
						disabled={!app.activeCollectionId}
					>
						{app.collection.name}{app.dirty ? ' •' : ''}
					</button>
					<span class="flex-none rounded-md bg-panel-2 px-1.5 py-0.5 text-[10px] tabular-nums text-faint">{requestCount}</span>
				</div>
				<!-- Kontrol koleksi di baris sendiri: select + 3 tombol tidak muat sebaris
				     dengan nama koleksi tanpa melimpah keluar panel. -->
				<div class="flex min-w-0 items-center gap-1">
					{#if app.collections.length}
						<select
							class="field min-w-0 flex-1 py-0.5 text-[10px]"
							value={app.activeCollectionId ?? ''}
							onchange={(e) => openCollection(Number(e.currentTarget.value))}
							aria-label="Koleksi"
						>
							{#each app.collections as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
						</select>
					{:else}
						<span class="min-w-0 flex-1 text-[10px] text-faint">Belum ada koleksi tersimpan</span>
					{/if}
					<span class="flex flex-none items-center gap-0.5">
						<button
							class="icon-btn"
							title="Header & auth koleksi"
							aria-label="Setelan koleksi"
							onclick={() => (scopePath = null)}
						>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
								<circle cx="12" cy="12" r="3" />
								<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h.1a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
							</svg>
						</button>
						<button
							class="icon-btn"
							title="Gabung koleksi lain ke koleksi ini"
							aria-label="Gabung koleksi"
							disabled={app.collections.length < 2 || !app.activeCollectionId}
							onclick={() => (merging = true)}
						>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
								<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />
							</svg>
						</button>
						<button
							class="icon-btn"
							title="Buat koleksi baru"
							aria-label="Koleksi baru"
							onclick={() => (creating = true)}
						>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
								<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7" />
								<path d="M12 11v6M9 14h6" />
							</svg>
						</button>
					</span>
				</div>
			</div>
			<Tree
				collection={app.collection}
				activeId={app.activeId}
				{onopen}
				ondelete={removeRequest}
				ondeletefolder={removeFolder}
				onaddfolder={createFolder}
				onrenamefolder={commitRename}
				onrenamerequest={renameReq}
				onscopefolder={(path) => (scopePath = path)}
				onmove={move}
				onmovemany={moveMany}
				ondeletemany={removeMany}
				onduplicate={duplicate}
				{curlFor}
			/>
			{:else if app.sidebar === 'history'}
				<div class="flex flex-none flex-wrap items-center gap-2 border-b border-edge bg-panel/30 px-3 py-1.5">
					<span class="caption min-w-0 flex-1 uppercase">Riwayat</span>
					<button
						class="btn min-w-0 px-2"
						aria-label="Hapus history"
						disabled={history.length === 0}
						onclick={() =>
							(pending = {
								title: 'Hapus history',
								message: `Semua ${history.length} entri riwayat workspace ini akan dihapus.`,
								detail: 'Koleksi, request, dan environment tidak terpengaruh.',
								confirmLabel: 'Hapus history',
								run: async () => {
									if (!app.wsId) return;
									await dataApi.clearHistory(app.wsId);
									await refreshHistory();
								}
							})}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
							<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
						</svg>
						<span class="truncate">Bersihkan</span>
					</button>
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto py-1.5 pb-12">
					{#if loadingHistory}
						<div class="flex items-center gap-2 px-3 py-2 text-[11px] text-dim">
							<span class="size-3 animate-spin rounded-full border border-edge-strong border-t-accent"
							></span>
							memuat…
						</div>
					{:else if history.length === 0}
						<div class="empty">
							<span>
								Belum ada history.<br />Kirim request dan hasilnya akan tercatat di sini.
							</span>
						</div>
					{:else}
						{#each history as h (h.id)}
							<!-- Seluruh baris adalah tombol: isi request dengan method + URL entri ini. -->
							<button
								class="group flex w-[calc(100%-0.75rem)] items-center gap-2 mx-1.5 rounded-md border-b border-edge/40 px-2 py-1.5 text-left text-[11px] transition-colors hover:bg-wash/5"
								title="Isi request dengan {h.method} {h.url}"
								aria-label="Isi request dari history {h.method} {h.url}"
								onclick={() => fillFromHistory(h)}
							>
								<span class="w-12 flex-none font-mono text-[10px] font-bold text-dim">{h.method}</span>
								<span class="min-w-0 flex-1 truncate">{h.url}</span>
								<span
									class="rounded px-1 font-mono text-[10px] font-bold tabular-nums {h.status && h.status < 400
										? 'bg-success-soft text-success'
										: 'bg-danger-soft text-danger'}">{h.status ?? 'ERR'}</span
								>
								<span class="tabular-nums text-faint">{fmtTime(h.created_at)}</span>
								<span class="flex-none text-dim opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true">
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5">
										<path d="M5 12h14M13 6l6 6-6 6" />
									</svg>
								</span>
							</button>
						{/each}
					{/if}
				</div>
		{:else}
			<EnvEditor />
		{/if}
	</div>
</aside>

{#if scopeTarget}
	<ScopeDialog
		bind:headers={scopeTarget.level.headers}
		bind:auth={scopeTarget.level.auth}
		bind:headersEnabled={scopeTarget.level.headers_enabled}
		bind:authEnabled={scopeTarget.level.auth_enabled}
		title={scopeTarget.title}
		subtitle={scopeTarget.subtitle}
		onchange={saveScope}
		onclose={() => (scopePath = undefined)}
	/>
{/if}

{#if renamingCollection}
	<PromptDialog
		title="Ganti nama koleksi"
		label="Nama koleksi"
		initial={app.collection.name}
		submitLabel="Simpan nama"
		onsubmit={async (name) => {
			renamingCollection = false;
			await renameCollection(name);
		}}
		oncancel={() => (renamingCollection = false)}
	/>
{/if}

{#if merging}
	<MergeDialog onclose={() => (merging = false)} />
{/if}

{#if creating}
	<PromptDialog
		title="Koleksi baru"
		label="Nama koleksi"
		placeholder="mis. API Pembayaran"
		submitLabel="Buat koleksi"
		onsubmit={submitCreate}
		oncancel={() => (creating = false)}
	/>
{/if}

{#if confirmingLogout && app.user}
	<ConfirmDialog
		title="Keluar dari Postmin?"
		message="Sesi akun {app.user.email} akan ditutup."
		detail={app.dirty ? 'Ada perubahan koleksi yang belum disimpan.' : undefined}
		confirmLabel="Keluar"
		onconfirm={() => {
			confirmingLogout = false;
			logout();
		}}
		oncancel={() => (confirmingLogout = false)}
	/>
{/if}

{#if pending}
	<ConfirmDialog
		title={pending.title}
		message={pending.message}
		detail={pending.detail}
		confirmLabel={pending.confirmLabel}
		onconfirm={() => {
			const action = pending?.run;
			pending = null;
			void action?.();
		}}
		oncancel={() => (pending = null)}
	/>
{/if}
