import { buildBody } from './api';
import type { Auth, MultipartField, ReqDef, Var } from './types';

/** Satu-satunya tempat aturan quoting shell, supaya hasil copy-paste selalu aman. */
function sh(s: string): string {
	return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Ganti `{{var}}` dengan nilai environment. Placeholder yang tidak ada dibiarkan apa adanya. */
export function resolveVars(text: string, vars: Record<string, Var>): string {
	return text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (all, name: string) => vars[name.trim()]?.value ?? all);
}

export interface CurlDefaults {
	/** Header warisan yang sudah disaring (hanya yang aktif). */
	headers: { name: string; value: string }[];
	auth: Auth;
	/** Nama header yang dimatikan di request ini. */
	disabled?: string[];
}

/**
 * Auth yang benar-benar dipakai server: auth request menang kalau bukan `inherit`,
 * dan `inherit` berarti memakai auth warisan dari koleksi/folder.
 */
function effectiveAuth(r: ReqDef, inherited: Auth): Auth {
	return r.auth.type === 'inherit' ? inherited : r.auth;
}

/** Header `Authorization`/`X-Key` untuk auth non-query. */
function authHeader(auth: Auth): [string, string] | null {
	switch (auth.type) {
		case 'bearer':
			return ['Authorization', `Bearer ${auth.token ?? ''}`];
		case 'basic':
			return ['Authorization', `Basic ${btoa(`${auth.username ?? ''}:${auth.password ?? ''}`)}`];
		case 'api_key':
			return auth.location === 'query' ? null : [auth.name ?? '', auth.value ?? ''];
		default:
			return null;
	}
}

export interface EffectiveRequest {
	url: string;
	method: string;
	headers: [string, string][];
	/** Body yang sudah di-resolve; `null` = tidak ada. */
	body: string | null;
	/** Multipart, di-resolve per field teks (file dilewati: nilainya tidak ada di browser). */
	multipart: MultipartField[] | null;
}

/**
 * Request yang benar-benar akan dikirim: variabel sudah diganti, header warisan digabung
 * (request menang per nama), auth efektif menjadi header, dan body memakai bentuk yang
 * sama dengan yang dikirim proxy. Dipakai toCurl dan generator snippet lain.
 */
export function toEffective(r: ReqDef, vars: Record<string, Var>, defaults?: CurlDefaults): EffectiveRequest {
	let url = resolveVars(r.url, vars);
	const auth = defaults ? effectiveAuth(r, defaults.auth) : r.auth;

	// API key di query bukan header: nilainya masuk ke URL, seperti yang dilakukan server.
	if (auth.type === 'api_key' && auth.location === 'query' && (auth.name ?? '').trim()) {
		const pair = `${encodeURIComponent(auth.name ?? '')}=${encodeURIComponent(resolveVars(auth.value ?? '', vars))}`;
		url += (url.includes('?') ? '&' : '?') + pair;
	}

	const headerLines: [string, string][] = [];
	const seen = new Set<string>();
	const push = (name: string, value: string) => {
		if (!name.trim()) return;
		const key = name.trim().toLowerCase();
		if (seen.has(key)) return;
		seen.add(key);
		headerLines.push([name.trim(), value]);
	};

	// Header warisan aktif dulu, lalu header request menimpa yang namanya sama.
	const off = new Set((defaults?.disabled ?? []).map((d) => d.trim().toLowerCase()));
	if (defaults) {
		for (const h of defaults.headers) {
			if (off.has(h.name.trim().toLowerCase())) continue;
			push(resolveVars(h.name, vars), resolveVars(h.value, vars));
		}
	}
	const a = authHeader(auth);
	if (a) push(a[0], resolveVars(a[1], vars));
	for (const [name, value] of r.headers) {
		if (!name.trim()) continue;
		const key = name.trim().toLowerCase();
		// Request menang: buang versi warisan, lalu tulis versi request.
		const i = headerLines.findIndex(([n]) => n.toLowerCase() === key);
		if (i >= 0) headerLines.splice(i, 1);
		seen.delete(key);
		push(resolveVars(name, vars), resolveVars(value, vars));
	}

	const body = buildBody(r);
	if (body !== null && !headerLines.some(([n]) => n.toLowerCase() === 'content-type')) {
		const guess = r.body.type === 'json' ? 'application/json' : 'application/x-www-form-urlencoded';
		headerLines.push(['Content-Type', guess]);
	}

	const multipart =
		r.body.type === 'multipart'
			? (r.body.multipart ?? []).map((f) => ({
					...f,
					value: f.value === undefined ? undefined : resolveVars(f.value, vars)
				}))
			: null;
	if (multipart && !headerLines.some(([n]) => n.toLowerCase() === 'content-type')) {
		headerLines.push(['Content-Type', 'multipart/form-data']);
	}

	return { url, method: r.method, headers: headerLines, body: body !== null ? resolveVars(body, vars) : null, multipart };
}

/** cURL yang mengirim hal yang sama dengan yang dikirim proxy. */
export function toCurl(r: ReqDef, vars: Record<string, Var>, defaults?: CurlDefaults): string {
	const eff = toEffective(r, vars, defaults);
	const args: string[] = [`curl ${sh(eff.url)}`];
	if (eff.method !== 'GET') args.push(`-X ${eff.method}`);
	if (eff.body !== null) args.push(`--data ${sh(eff.body)}`);
	if (eff.multipart) {
		for (const f of eff.multipart) {
			args.push(
				f.file
					? `-F ${sh(`${f.name}=@${f.file.file_name}`)}`
					: `-F ${sh(`${f.name}=${f.value ?? ''}`)}`
			);
		}
	}
	for (const [name, value] of eff.headers) args.push(`-H ${sh(`${name}: ${value}`)}`);
	return args.join(' \\\n  ');
}
