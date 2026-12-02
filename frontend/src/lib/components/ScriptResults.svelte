<script lang="ts">
	import type { ScriptRun } from '../types';

	let {
		result,
		run,
		running,
		onrun
	}: {
		result: import('../types').Result | null;
		run: ScriptRun | null;
		running: boolean;
		onrun: () => void;
	} = $props();

	const total = $derived(run ? run.tests.length : 0);
	const passed = $derived(run ? run.tests.filter((t) => t.passed).length : 0);
	const phase = $derived(
		!run ? 'idle' : run.error ? 'error' : total === 0 ? 'empty' : passed === total ? 'pass' : 'fail'
	);

	/**
	 * Collapse is presentation only: the results stay mounted so a re-render cannot lose
	 * them, and the header keeps reporting the ratio while the body is hidden.
	 */
	let open = $state(true);
	let expanded = $derived(open && !!run);

	const badge = $derived(
		phase === 'pass'
			? 'text-success bg-success-soft border-success/30'
			: phase === 'fail' || phase === 'error'
				? 'text-danger bg-danger-soft border-danger/30'
				: 'text-dim bg-wash/5 border-edge'
	);
</script>

<section class="flex flex-none flex-col border-t border-edge bg-panel" aria-label="Hasil tests">
	<div class="flex flex-wrap items-center gap-2 px-3 py-1.5">
		<button
			class="icon-btn flex-none"
			aria-expanded={expanded}
			aria-label={expanded ? 'Ciutkan panel tests' : 'Bentangkan panel tests'}
			title={expanded ? 'Ciutkan' : 'Bentangkan'}
			disabled={!run}
			onclick={() => (open = !open)}
		>
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
				{#if expanded}
					<path d="m6 9 6 6 6-6" />
				{:else}
					<path d="m9 6 6 6-6 6" />
				{/if}
			</svg>
		</button>
		<span class="text-[11.5px] font-semibold">Tests</span>
		<span class="rounded-full border px-2 py-0.5 font-mono text-[10.5px] {badge}">
			{#if phase === 'pass' || phase === 'fail'}
				{passed}/{total} lulus
			{:else if phase === 'error'}
				skrip gagal
			{:else if phase === 'empty'}
				tidak ada test
			{:else}
				belum dijalankan
			{/if}
		</span>
		{#if run?.logs?.length}
			<span class="text-[10.5px] text-faint">{run.logs.length} log</span>
		{/if}
		<button
			class="btn ml-auto"
			onclick={onrun}
			disabled={running || !result}
			title={!result ? 'Kirim request dulu' : 'Jalankan skrip tests pada response ini'}
		>
			{#if running}
				<span class="size-3 animate-spin rounded-full border-2 border-edge-strong border-t-accent"></span>
				Menjalankan…
			{:else}
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
					<path d="M6 4l14 8-14 8V4Z" />
				</svg>
				Jalankan tests
			{/if}
		</button>
	</div>

		{#if run && open}
			<div class="max-h-40 overflow-auto border-t border-edge px-3 py-1.5 font-mono text-[11px]">
				{#if run.error}
					<p class="rounded-md bg-danger-soft px-2 py-1 text-danger">✗ {run.error}</p>
				{/if}
				{#each run.tests as t (t.name + t.passed)}
					<p class="flex items-start gap-1.5 rounded-md px-2 py-0.5 {t.passed ? 'text-success' : 'bg-danger-soft/50 text-danger'}">
						<span aria-hidden="true">{t.passed ? '✓' : '✗'}</span>
						<span>
							{t.name}{#if !t.passed && t.error}<span class="text-dim"> — {t.error}</span>{/if}
						</span>
					</p>
				{/each}
			{#each run.logs as l (l.level + l.message)}
				<p class="py-0.5 text-dim"><span class="text-faint">[{l.level}]</span> {l.message}</p>
			{/each}
			{#if Object.keys(run.set).length || run.unset.length}
				<p class="py-0.5 text-info/90">
					variabel diubah: {Object.keys(run.set).join(', ')}{run.unset.length
						? ` (hapus: ${run.unset.join(', ')})`
						: ''}
				</p>
			{/if}
			{#if total === 0 && !run.error && run.logs.length === 0}
				<p class="py-0.5 text-dim">
					Skrip tests tidak memanggil <span class="text-ink">pm.test()</span>.
				</p>
			{/if}
		</div>
	{/if}
</section>
