/**
 * Setelan request yang dipakai setiap pengiriman: timeout, redirect, verifikasi TLS.
 * Disimpan di localStorage karena ini preferensi perangkat, bukan data workspace.
 */
export interface Settings {
	/** ms; server meng-clamp ke batas konfigurasinya. */
	timeoutMs: number;
	followRedirects: boolean;
	verifyTls: boolean;
}

const KEY = 'postmin.settings';
const DEFAULTS: Settings = { timeoutMs: 30000, followRedirects: true, verifyTls: true };

function load(): Settings {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return { ...DEFAULTS };
		const parsed = JSON.parse(raw) as Partial<Settings>;
		return {
			timeoutMs: clampTimeout(parsed.timeoutMs),
			followRedirects: parsed.followRedirects !== false,
			verifyTls: parsed.verifyTls !== false
		};
	} catch {
		return { ...DEFAULTS };
	}
}

/** 1 detik sampai 2 menit: cukup lebar untuk koneksi lambat, tetap di bawah batas server. */
export function clampTimeout(ms: number | undefined): number {
	const n = Number(ms);
	if (!Number.isFinite(n)) return DEFAULTS.timeoutMs;
	return Math.min(120000, Math.max(1000, Math.round(n)));
}

export const settings: Settings = $state(load());

export function saveSettings(next: Settings) {
	settings.timeoutMs = clampTimeout(next.timeoutMs);
	settings.followRedirects = next.followRedirects;
	settings.verifyTls = next.verifyTls;
	try {
		localStorage.setItem(KEY, JSON.stringify({ ...settings }));
	} catch {
		/* storage diblok: setelan tetap berlaku untuk sesi ini */
	}
}

export function resetSettings() {
	saveSettings({ ...DEFAULTS });
}
