import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig({
	// SvelteKit 3: konfigurasi lewat plugin, bukan svelte.config.js.
	plugins: [
		tailwindcss(),
		sveltekit({
			// SPA: seluruh UI jalan di browser, backend tetap sumber kebenaran untuk data.
			adapter: adapter({ fallback: 'index.html' }),
			// SvelteKit tahu hash script inline bootstrap-nya sendiri; kita tidak.
			// CSP-nya ditulis sebagai <meta> di index.html, jadi header server tidak
			// boleh menetapkan script-src (kalau keduanya ada, yang lebih ketat menang).
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'connect-src': ['self']
				}
			}
		})
	],
	server: {
		proxy: {
			// Dev: teruskan /api ke postmin-api supaya tidak kena CORS.
			// Default mengikuti `cargo run -p postmin-api` (8080); 8085 dipakai saat
			// API dijalankan lewat docker compose. Ubah sesuai tempat API hidup.
			// Header Origin di-rewrite ke target: guard CSRF backend membandingkan
			// Origin dengan Host, dan Host diubah changeOrigin ke target.
			'/api': {
				target: loadEnv('development', '.', '').POSTMIN_API_TARGET ?? 'http://127.0.0.1:8080',
				changeOrigin: true,
				headers: { origin: loadEnv('development', '.', '').POSTMIN_API_TARGET ?? 'http://127.0.0.1:8080' }
			}
		}
	}
});
