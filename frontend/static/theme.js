/*
 * Restore the saved theme before first paint.
 *
 * Loaded as a blocking <script src> in <head>: CSP only allows 'self' (no inline
 * scripts), and running here is the only way to set data-theme before the stylesheet
 * paints, so a light-theme user never sees a dark flash on reload.
 */
try {
	var saved = localStorage.getItem('postmin.theme');
	if (saved === 'light' || saved === 'dark') {
		document.documentElement.dataset.theme = saved;
	}
} catch (e) {
	/* storage blocked or full: keep the default dark theme */
}
