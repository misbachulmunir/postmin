import { toEffective, type CurlDefaults, type EffectiveRequest } from './curl';
import type { ReqDef, Var } from './types';

/**
 * Generator snippet dari request efektif (variabel sudah diganti), jadi hasil tempel di
 * terminal/editor lain mengirim hal yang sama persis dengan tombol Send.
 */
export type SnippetLang = 'curl' | 'httpie' | 'fetch' | 'axios' | 'python' | 'php' | 'go' | 'rust';

export const SNIPPET_LANGS: { id: SnippetLang; label: string }[] = [
	{ id: 'curl', label: 'cURL' },
	{ id: 'httpie', label: 'HTTPie' },
	{ id: 'fetch', label: 'JavaScript fetch' },
	{ id: 'axios', label: 'JavaScript axios' },
	{ id: 'python', label: 'Python requests' },
	{ id: 'php', label: 'PHP cURL' },
	{ id: 'go', label: 'Go net/http' },
	{ id: 'rust', label: 'Rust reqwest' }
];

function q(s: string): string {
	return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function dq(s: string): string {
	return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Escape untuk string literal bahasa C-like (PHP/Go/JS) yang memakai kutip ganda. */
function jsonish(s: string): string {
	return JSON.stringify(s);
}

function headerObject(eff: EffectiveRequest): string {
	return eff.headers.map(([k, v]) => `${jsonish(k)}: ${jsonish(v)}`).join(', ');
}

export function snippet(lang: SnippetLang, r: ReqDef, vars: Record<string, Var>, defaults?: CurlDefaults): string {
	const eff = toEffective(r, vars, defaults);
	// Multipart tidak punya padanan ringkas di semua bahasa; cURL/HTTPie memakai -F.
	const hasFile = eff.multipart?.some((f) => f.file) ?? false;

	switch (lang) {
		case 'curl': {
			const args = [`curl ${q(eff.url)}`];
			if (eff.method !== 'GET') args.push(`-X ${eff.method}`);
			for (const [k, v] of eff.headers) args.push(`-H ${q(`${k}: ${v}`)}`);
			if (eff.multipart) {
				for (const f of eff.multipart) {
					args.push(`-F ${q(f.file ? `${f.name}=@${f.file.file_name}` : `${f.name}=${f.value ?? ''}`)}`);
				}
			} else if (eff.body !== null) {
				args.push(`--data ${q(eff.body)}`);
			}
			return args.join(' \\\n  ');
		}

		case 'httpie': {
			const parts = ['http', eff.method !== 'GET' ? eff.method : '', q(eff.url)];
			for (const [k, v] of eff.headers) parts.push(`${q(`${k}:${v}`)}`);
			let out = parts.filter(Boolean).join(' ');
			if (eff.body !== null && !eff.multipart) {
				out += ` <<< ${q(eff.body)}`;
			}
			if (hasFile) out += '\n# multipart: lampirkan file dengan @path di HTTPie';
			return out;
		}

		case 'fetch': {
			const init: string[] = [`method: ${jsonish(eff.method)}`];
			if (eff.headers.length) init.push(`headers: { ${headerObject(eff)} }`);
			if (eff.body !== null && !eff.multipart) init.push(`body: ${jsonish(eff.body)}`);
			return [
				`const res = await fetch(${jsonish(eff.url)}, {`,
				...init.map((l) => `  ${l},`),
				'});',
				'const data = await res.json();',
				'console.log(data);'
			].join('\n');
		}

		case 'axios': {
			const cfg = [`method: ${jsonish(eff.method.toLowerCase())}`, `url: ${jsonish(eff.url)}`];
			if (eff.headers.length) cfg.push(`headers: { ${headerObject(eff)} }`);
			if (eff.body !== null && !eff.multipart) {
				// `data` dikirim sebagai teks mentah supaya hasilnya identik dengan Send.
				cfg.push(`data: ${jsonish(eff.body)}`);
			}
			return [
				`const { data } = await axios({`,
				...cfg.map((l) => `  ${l},`),
				'});',
				'console.log(data);'
			].join('\n');
		}

		case 'python': {
			const lines = ['import requests', '', `url = ${jsonish(eff.url)}`];
			if (eff.headers.length) {
				lines.push('headers = {');
				for (const [k, v] of eff.headers) lines.push(`    ${jsonish(k)}: ${jsonish(v)},`);
				lines.push('}');
			}
			if (eff.body !== null && !eff.multipart) lines.push(`data = ${jsonish(eff.body)}`);
			const kwargs = [`url`];
			if (eff.headers.length) kwargs.push('headers=headers');
			if (eff.body !== null && !eff.multipart) kwargs.push('data=data');
			lines.push(
				'',
				`res = requests.request(${[jsonish(eff.method), ...kwargs].join(', ')})`,
				'print(res.status_code, res.text)'
			);
			if (eff.multipart) lines.push('# multipart: gunakan files={"field": open(path, "rb")}');
			return lines.join('\n');
		}

		case 'php': {
			const lines = [
				'<?php',
				`$ch = curl_init(${jsonish(eff.url)});`,
				`curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${jsonish(eff.method)});`,
				'curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);'
			];
			if (eff.headers.length) {
				lines.push(
					`curl_setopt($ch, CURLOPT_HTTPHEADER, [`,
					...eff.headers.map(([k, v]) => `    ${jsonish(`${k}: ${v}`)},`),
					']);'
				);
			}
			if (eff.body !== null && !eff.multipart) {
				lines.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, ${jsonish(eff.body)});`);
			}
			lines.push('$body = curl_exec($ch);', 'curl_close($ch);', 'echo $body;');
			return lines.join('\n');
		}

		case 'go': {
			const lines = [
				'package main',
				'',
				'import (',
				'\t"io"',
				'\t"net/http"',
				'\t"os"',
				'\t"strings"',
				')',
				'',
				'func main() {'
			];
			const bodyArg =
				eff.body !== null && !eff.multipart ? `strings.NewReader(${jsonish(eff.body)})` : 'nil';
			lines.push(
				`\treq, _ := http.NewRequest(${jsonish(eff.method)}, ${jsonish(eff.url)}, ${bodyArg})`
			);
			for (const [k, v] of eff.headers) {
				lines.push(`\treq.Header.Set(${jsonish(k)}, ${jsonish(v)})`);
			}
			lines.push(
				'\tres, _ := http.DefaultClient.Do(req)',
				'\tdefer res.Body.Close()',
				'\tio.Copy(os.Stdout, res.Body)',
				'}'
			);
			return lines.join('\n');
		}

		case 'rust': {
			const method = eff.method.toLowerCase();
			const lines = [`let client = reqwest::Client::new();`];
			lines.push(`let res = client.${method}(${jsonish(eff.url)})`);
			for (const [k, v] of eff.headers) {
				lines.push(`    .header(${jsonish(k)}, ${jsonish(v)})`);
			}
			if (eff.body !== null && !eff.multipart) lines.push(`    .body(${jsonish(eff.body)})`);
			lines.push('    .send()', '    .await?;', 'let text = res.text().await?;');
			return lines.join('\n');
		}
	}
}
