import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { useReadingListsStore } from '../../../resources/ext.readingLists.special/store.js';

const APP_PATH = '../../../resources/ext.readingLists.special/App.vue';
const HIDDEN_CLASS = 'reading-lists-privacy-indicator--hidden';

async function mountApp() {
	const App = ( await import( APP_PATH ) ).default;
	return mount( App, {
		global: {
			plugins: [ createTestingPinia() ],
			mocks: { $route: { path: '/' } }
		}
	} );
}

describe( 'App', () => {
	let privacyIndicator;

	beforeEach( () => {
		document.body.innerHTML =
			'<h1><span class="reading-lists-title-text">Saved</span>' +
			'<span class="reading-lists-privacy-indicator"></span></h1>';
		privacyIndicator = document.querySelector( '.reading-lists-privacy-indicator' );
	} );

	it( 'hides the privacy indicator on a custom list and shows it again on the overview', async () => {
		await mountApp();
		const store = useReadingListsStore();

		store.title = 'Favorite Dogs';
		await nextTick();
		expect( privacyIndicator.classList.contains( HIDDEN_CLASS ) ).toBe( true );

		store.title = '';
		store.listInfoIsLoading = false;
		await nextTick();
		expect( privacyIndicator.classList.contains( HIDDEN_CLASS ) ).toBe( false );
	} );
} );
