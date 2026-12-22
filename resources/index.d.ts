// eslint-disable-next-line spaced-comment
/// <reference types="@wikimedia/types-wikimedia" />
// /MwVue.d.ts

declare module '*.vue' {
	import { DefineComponent } from 'vue';
	import './types.js';
	const component: DefineComponent<Record<string, unknown>>;
	export default component;
}
