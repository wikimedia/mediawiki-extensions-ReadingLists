import { mount } from '@vue/test-utils';

const PLAY_STORE_LINK = 'https://play.google.com/store/apps/details?id=org.wikipedia';
const APP_STORE_LINK = 'https://apps.apple.com/app/wikipedia/id324715238';

async function mountImportDialog() {
	vi.resetModules();
	const config = {
		ReadingListAndroidAppDownloadLink: PLAY_STORE_LINK,
		ReadingListiOSAppDownloadLink: APP_STORE_LINK,
		ReadingListsAnonymizedPreviews: false
	};
	vi.doMock( '../../../resources/config.json', () => ( { ...config, default: config } ) );
	const { default: ImportDialog } = await import(
		'../../../resources/ext.readingLists.special.importDialog/components/ImportDialog.vue'
	);
	return mount( ImportDialog, { attachTo: document.body } );
}

describe( 'ImportDialog', () => {
	afterEach( () => {
		document.body.innerHTML = '';
	} );

	it( 'matches the snapshot', async () => {
		await mountImportDialog();

		expect( document.body.querySelector( '.cdx-dialog' ) ).toMatchSnapshot();
	} );
} );
