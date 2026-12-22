import 'vue';

declare module 'vue' {
	// MediaWiki's `vue` ResourceLoader module adds this at runtime; upstream `vue` has no
	// equivalent. Declared locally (rather than relying solely on @wikimedia/types-wikimedia's
	// own copy) so it augments the same `vue` package instance this extension's code resolves,
	// even if a different `vue` version ends up nested under that package's node_modules.
	export const createMwApp: typeof import( 'vue' ).createApp;
}
