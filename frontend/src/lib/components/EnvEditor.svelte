<script lang="ts">
	import { app, activeEnv, saveEnvironment } from '#lib/state.svelte';
	import { demoEnvironment } from '#lib/api';

	const env = $derived(activeEnv());
	const pairs = $derived(Object.entries(env.vars));

	// Ditulis sebagai string supaya `{{...}}` tidak dibaca Svelte sebagai ekspresi.
	const HINT = 'Variabel dinamis: {{$uuid}} {{$timestamp}} {{$randomInt}} {{$isoTimestamp}}';

	function setVar(key: string, value: string) {
		env.vars[key] = { ...env.vars[key], value };
	}
	function renameVar(oldKey: string, nextKey: string) {
		if (oldKey === nextKey) return;
		const key = nextKey.trim();
		if (key === '') return;
		if (env.vars[key]) return; // jangan timpa variabel lain
		const entries = Object.entries(env.vars).map(([k, v]) =>
			k === oldKey ? [key, v] : [k, v]
		);
		env.vars = Object.fromEntries(entries);
	}
	function toggleSecret(key: string) {
		env.vars[key] = { ...env.vars[key], secret: !env.vars[key].secret };
	}
	function removeVar(key: string) {
		delete env.vars[key];
	}
	function addVar() {
		let n = 1;
		while (env.vars[`var${n}`]) n++;
		env.vars[`var${n}`] = { value: '' };
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex flex-wrap items-center gap-2 border-b border-edge bg-panel/30 px-3 py-2">
		<select
			class="field min-w-0 flex-1 px-2 py-1 text-[11px]"
			bind:value={app.envIndex}
			aria-label="Environment aktif"
		>
			{#each app.environments as e, i (e.name + i)}<option value={i}>{e.name}</option>{/each}
		</select>
		<button class="btn min-w-0 px-2" onclick={addVar}>
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5 flex-none" aria-hidden="true">
				<path d="M12 5v14M5 12h14" />
			</svg>
			<span class="truncate">Variabel</span>
		</button>
		<button class="btn ml-auto min-w-0 px-2" onclick={saveEnvironment}>
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 flex-none" aria-hidden="true">
				<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" /><path d="M17 21v-8H7v8M7 3v5h8" />
			</svg>
			<span class="truncate">Simpan</span>
		</button>
	</div>

	<div class="min-h-0 flex-1 overflow-auto p-3 pb-12">
		{#if pairs.length === 0}
			<p class="text-xs text-dim">
				Belum ada variabel. Tambahkan misalnya <code>base_url</code> lalu pakai
				<code>&#123;&#123;base_url}}</code> di URL.
			</p>
		{:else}
			<div class="mb-1 flex gap-1 pl-0.5">
				<span class="caption min-w-0 flex-1 uppercase">Nama</span>
				<span class="caption min-w-0 flex-[1.4] uppercase">Value</span>
			</div>
			{#each pairs as [key, v] (key)}
				<div class="mb-1 flex items-center gap-1 rounded-lg px-1 py-1 transition-colors hover:bg-wash/[0.03]">
					<input
						class="field min-w-0 flex-1"
						value={key}
						spellcheck="false"
						aria-label="Nama variabel"
						onchange={(e) => renameVar(key, e.currentTarget.value)}
					/>
					<input
						class="field min-w-0 flex-[1.4]"
						type={v.secret ? 'password' : 'text'}
						value={v.value}
						oninput={(e) => setVar(key, e.currentTarget.value)}
						spellcheck="false"
					/>
					<button
						class="btn min-w-0 flex-none px-1.5 py-0.5 text-[10.5px] {v.secret ? 'border-accent/50 bg-accent-soft text-accent' : ''}"
						onclick={() => toggleSecret(key)}
						title="Tandai sebagai secret (di-mask, tidak ikut export)"
						aria-pressed={v.secret}
					>
						<span class="truncate">{v.secret ? 'secret' : 'biasa'}</span>
					</button>
					<button class="icon-btn size-6 flex-none" aria-label="Hapus {key} dari environment" onclick={() => removeVar(key)}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
							<path d="M6 6l12 12M18 6L6 18" />
						</svg>
					</button>
				</div>
			{/each}
		{/if}
		<p class="mt-3 text-[11px] text-dim">{HINT}</p>
	</div>
</div>
