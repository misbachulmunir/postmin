<script lang="ts">
	import { activeEnv } from '#lib/state.svelte';
	import { SNIPPET_LANGS, snippet, type SnippetLang } from '#lib/snippet';
	import type { CurlDefaults } from '#lib/curl';
	import type { ReqDef } from '#lib/types';

	let {
		request,
		defaults,
		onclose
	}: {
		request: ReqDef;
		defaults: CurlDefaults;
		onclose: () => void;
	} = $props();

	let lang = $state<SnippetLang>('curl');
	let copied = $state(false);

	const code = $derived(snippet(lang, request, activeEnv().vars, defaults));

	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			copied = false;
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
		class="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-edge bg-panel shadow-2xl"
		role="dialog"
		aria-modal="true"
		aria-label="Kode request"
	>
		<div class="flex items-center gap-2.5 border-b border-edge px-4 py-3">
			<span class="grid size-7 flex-none place-items-center rounded-lg bg-accent-soft text-accent" aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4">
					<path d="m8 6-6 6 6 6M16 6l6 6-6 6" />
				</svg>
			</span>
			<div class="min-w-0">
				<p class="text-sm font-semibold leading-tight">Kode request</p>
				<p class="truncate text-[11px] text-dim">{request.name}</p>
			</div>
			<button class="icon-btn ml-auto size-7" onclick={onclose} aria-label="Tutup" title="Tutup">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-3.5" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>

		<div class="flex flex-wrap gap-1 border-b border-edge px-4 py-2">
			{#each SNIPPET_LANGS as l (l.id)}
				<button
					class="tab {lang === l.id ? 'tab-on' : ''}"
					aria-pressed={lang === l.id}
					onclick={() => (lang = l.id)}
				>
					{l.label}
				</button>
			{/each}
		</div>

		<div class="min-h-0 flex-1 overflow-auto p-4">
			<pre
				class="select-all whitespace-pre rounded-lg border border-edge bg-bg p-3 font-mono text-[11px] leading-relaxed">{code}</pre>
		</div>

		<div class="flex items-center gap-2 border-t border-edge px-4 py-3">
			<p class="min-w-0 flex-1 text-[10.5px] text-faint">
				Variabel environment sudah diganti dengan nilainya. Secret ikut tergambar di sini.
			</p>
			<button class="btn btn-primary" onclick={copy}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
					{#if copied}
						<path d="M20 6 9 17l-5-5" />
					{:else}
						<rect x="9" y="9" width="12" height="12" rx="2" />
						<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
					{/if}
				</svg>
				{copied ? 'Tersalin' : 'Salin'}
			</button>
		</div>
	</div>
</div>
