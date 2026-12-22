import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { useReadingListsStore } from '../../../resources/ext.readingLists.special/store.js';

// Imported rather than required so the test and the component under test share
// the same module instance, which is what makes `api.stubApi()` take effect.
import api from '../../../resources/ext.readingLists.api/index.js';
import i18n from '../../../i18n/en.json';
import { nextTick } from 'vue';
// Resolves to tests/unit-js/vueRouterStub.js, the same stub instance Entries gets.
import { useRouter } from 'vue-router';
import { resetMockSession } from 'mediawiki.storage';

const ENTRIES_PATH = '../../../resources/ext.readingLists.special/pages/Entries.vue';
const NAVIGATION_BAR_PATH = '../../../resources/ext.readingLists.special/components/NavigationBar.vue';
const DELETE_DIALOG_PATH = '../../../resources/ext.readingLists.special/components/DeleteCollectionDialog.vue';

const LIST = require( '../fixtures/list.json' );
const ENTRIES = require( '../fixtures/entries.json' );
const ENTRIES2 = require( '../fixtures/entries2.json' );
const PAGES = require( '../fixtures/pages.json' );
const ALL_ENTRIES = require( '../fixtures/allentries.json' );
const ALL_PAGES = require( '../fixtures/allpages.json' );

function setupEntriesApiStub() {
	return api.stubApi( {
		get: vi.fn( ( { action, meta, rllist, list, rlelists, prop, rlecontinue } ) => {
			if ( action === 'query' ) {
				if ( meta === 'readinglists' && rllist === 12345 ) {
					return LIST;
				} else if ( list === 'readinglistentries' && rlelists === 12345 && !rlecontinue ) {
					return ENTRIES;
				} else if ( list === 'readinglistentries' && rlelists === 12345 && rlecontinue ) {
					return ENTRIES2;
				} else if ( prop !== undefined ) {
					return PAGES;
				}
			}
		} )
	} );
}

function setupAllItemsApiStub() {
	return api.stubApi( {
		get: vi.fn( ( { action, list, rlelists, prop } ) => {
			if ( action === 'query' ) {
				if ( list === 'readinglistentries' && rlelists === undefined ) {
					return ALL_ENTRIES;
				} else if ( prop !== undefined ) {
					return ALL_PAGES;
				}
			}
		} )
	} );
}

/**
 * Create a promise that the test resolves or rejects later.
 *
 * @return {{promise: Promise, resolve: Function, reject: Function}}
 */
function createDeferred() {
	const deferred = {};
	deferred.promise = new Promise( ( resolve, reject ) => {
		deferred.resolve = resolve;
		deferred.reject = reject;
	} );
	return deferred;
}

/**
 * Find the "Show more items" button. The navigation bar also renders Codex
 * buttons, so a plain `.cdx-button` selector is ambiguous.
 *
 * @param {Object} wrapper
 * @return {Object|undefined}
 */
function findShowMoreButton( wrapper ) {
	return wrapper.findAll( '.cdx-button' )
		.find( ( button ) => button.text() === 'Show more items' );
}

/**
 * Add the view prop the router would pass, unless the test sets one.
 *
 * @param {Object} props
 * @return {Object}
 */
function withView( props ) {
	const view = props.listId || props.imported ? 'collection' : 'all_items';
	return { view, ...props };
}

/**
 * Mount the Entries component with the pinia testing plugin.
 *
 * @param {Object} props
 * @param {Object} slots
 * @return {Object}
 */
async function mountEntries( props = { listId: 12345 }, slots = undefined ) {
	const Entries = ( await import( ENTRIES_PATH ) ).default;
	const options = {
		props: withView( props ),
		// By default, actions are stubbed into a no-op jest mock. We want the full, working actions
		// from the store for these tests.
		global: { plugins: [ createTestingPinia( { stubActions: false } ) ] }
	};
	if ( slots ) {
		options.slots = slots;
	}
	return mount( Entries, options );
}

describe( 'Entries', () => {
	beforeEach( () => {
		mw.config.get = vi.fn( ( key ) => {
			// Disable the beta survey.
			if ( key === 'wgReadingListsEnableBetaQuickSurvey' ) {
				return false;
			}
		} );
		mw.util.getUrl = vi.fn( ( path ) => `/wiki/${ path }` );
		mw.util.wikiUrlencode = vi.fn( ( path ) => path );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	describe( 'rendering', () => {
		test( 'renders with toolbar disabled', async () => {
			setupEntriesApiStub();

			const wrapper = await mountEntries();

			await flushPromises();

			expect( wrapper.element ).toMatchSnapshot();
		} );

		test( 'renders "Show more items" button', async () => {
			setupEntriesApiStub();

			const wrapper = await mountEntries();

			await flushPromises();

			const showMoreButton = findShowMoreButton( wrapper );
			expect( showMoreButton ).toBeDefined();
			expect( showMoreButton.text() ).toBe( 'Show more items' );
		} );

		test( 'measures the mounted wrapper before rendering the list to load complete rows', async () => {
			setupEntriesApiStub();
			const getEntries = vi.spyOn( api, 'getEntries' );
			// A grid with 5 columns.
			const getComputedStyle = vi.spyOn( window, 'getComputedStyle' ).mockReturnValue( {
				gridTemplateColumns: '200px 200px 200px 200px 200px'
			} );

			const wrapper = await mountEntries();
			const grid = wrapper.get( '.reading-lists-items-wrapper' );

			expect( wrapper.vm.listInfoIsLoading ).toBe( true );
			expect( grid.element.children ).toHaveLength( 0 );
			expect( wrapper.find( '.reading-lists-items' ).exists() ).toBe( false );
			expect( getComputedStyle ).toHaveBeenCalledWith( grid.element );

			await flushPromises();

			const limit = getEntries.mock.calls[ 0 ][ 3 ];
			expect( limit ).toBe( 15 );
			expect( wrapper.get( '.reading-lists-items-wrapper' ).element ).toBe( grid.element );
			expect( grid.get( '.reading-lists-items' ).attributes( 'aria-hidden' ) ).toBeUndefined();
			wrapper.unmount();
		} );

		test( 'renders the empty state without an empty list element', async () => {
			setupEntriesApiStub();
			vi.spyOn( api, 'getEntries' ).mockResolvedValue( { entries: [], next: null } );

			const wrapper = await mountEntries();
			await flushPromises();

			expect( wrapper.get( '.reading-lists-items-wrapper' ).element.children ).toHaveLength( 0 );
			expect( wrapper.find( '.reading-lists-items' ).exists() ).toBe( false );
			expect( wrapper.find( '.reading-lists-empty' ).exists() ).toBe( true );
			wrapper.unmount();
		} );

		test( 'loads 12 entries in mobile list view without measuring columns', async () => {
			vi.spyOn( window, 'innerWidth', 'get' ).mockReturnValue( 375 );
			setupEntriesApiStub();
			const getEntries = vi.spyOn( api, 'getEntries' );
			const getComputedStyle = vi.spyOn( window, 'getComputedStyle' );

			const wrapper = await mountEntries();

			await flushPromises();

			expect( getEntries.mock.calls[ 0 ][ 3 ] ).toBe( 12 );
			expect( getComputedStyle ).not.toHaveBeenCalledWith(
				wrapper.get( '.reading-lists-items-wrapper' ).element
			);
			expect( wrapper.get( '.reading-lists-items-wrapper' ).classes() )
				.not.toContain( 'reading-lists-items-wrapper--grid-view' );
			expect( wrapper.get( '.reading-lists-items' ).classes() )
				.not.toContain( 'reading-lists-items--grid-view' );
			wrapper.unmount();
		} );

		test( 'remeasures the grid when loading more entries after a column change', async () => {
			setupEntriesApiStub();
			const entries = Array.from( { length: 28 }, ( _, i ) => ( {
				id: i + 1,
				title: `Page ${ i + 1 }`,
				url: `/wiki/Page_${ i + 1 }`
			} ) );
			const getEntries = vi.spyOn( api, 'getEntries' )
				.mockResolvedValueOnce( { entries: entries.slice( 0, 15 ), next: 'next-page' } )
				.mockResolvedValueOnce( { entries: entries.slice( 15 ), next: null } );
			const getComputedStyle = vi.spyOn( window, 'getComputedStyle' ).mockReturnValue( {
				gridTemplateColumns: '200px 200px 200px 200px 200px'
			} );

			const wrapper = await mountEntries();
			await flushPromises();

			getComputedStyle.mockClear().mockReturnValue( {
				gridTemplateColumns: '250px 250px 250px 250px'
			} );
			await findShowMoreButton( wrapper ).trigger( 'click' );
			await flushPromises();

			expect( getComputedStyle ).toHaveBeenCalledWith(
				wrapper.get( '.reading-lists-items-wrapper' ).element
			);
			expect( getEntries ).toHaveBeenNthCalledWith(
				2, 12345, 'updated', 'descending', 13, 'next-page', [ '@local' ]
			);
			expect( wrapper.findAll( '.reading-lists-item' ) ).toHaveLength( 28 );
			wrapper.unmount();
		} );

		test( 'renders all items from all lists on special page', async () => {
			setupAllItemsApiStub();

			const wrapper = await mountEntries( {} );
			const store = useReadingListsStore();

			await flushPromises();

			expect( store.listItems.length ).toBeGreaterThan( 0 );
			expect( wrapper.find( 'ul.reading-lists-items' ).attributes( 'aria-label' ) )
				.toBe( 'All items' );
			expect( wrapper.element ).toMatchSnapshot();
		} );

		test( 'renders import dialog slot content', async () => {
			const wrapper = await mountEntries(
				{ imported: {
					name: 'Imported list',
					description: '',
					default: false,
					list: []
				} },
				{ 'import-dialog': '<div class="mock-import-dialog"></div>' }
			);

			await flushPromises();
			await wrapper.vm.$nextTick();

			expect( wrapper.find( '.mock-import-dialog' ).exists() ).toBe( true );
		} );
	} );

	describe( 'navigation bar', () => {
		test( 'renders the nav bar', async () => {
			setupAllItemsApiStub();

			const wrapper = await mountEntries( {} );
			const store = useReadingListsStore();

			await flushPromises();

			expect( store.listItemsAreLoading ).toBe( false );
			expect( store.listItems.length ).toBeGreaterThan( 0 );
			expect( wrapper.vm.showNavBar ).toBe( true );
			expect( wrapper.element ).toMatchSnapshot();
		} );

		test( 'reads collections fresh so the item counts are current', async () => {
			resetMockSession();
			const listWithSize = ( size ) => ( {
				query: { readinglists: [ { id: 2, name: 'A', default: false, size } ] }
			} );
			const get = vi.fn( () => listWithSize( 1 ) );
			api.stubApi( { get } );

			// Fill the session cache with a stale size, as the bookmark popover would.
			await api.getListsAll();
			get.mockImplementation( () => listWithSize( 2 ) );
			mw.msg.mockClear();

			const wrapper = await mountEntries( {
				view: 'all_collections'
			} );

			await flushPromises();

			expect( get ).toHaveBeenCalledTimes( 2 );
			expect( mw.msg ).toHaveBeenCalledWith( 'readinglists-total-articles', '2' );
			expect( wrapper.findAll( '.reading-lists-all-collections__list-item' ) ).toHaveLength( 1 );
			wrapper.unmount();
		} );

		test( 'nav bar only renders after content has finished loading', async () => {
			// Keep the requests pending, so that the content stays in the loading state.
			api.stubApi( { get: vi.fn( () => new Promise( () => {} ) ) } );
			const wrapper = await mountEntries( {} );
			const store = useReadingListsStore();

			expect( store.listItemsAreLoading ).toBe( true );
			expect( store.listItems.length ).toBe( 0 );
			expect( wrapper.vm.showNavBar ).toBe( false );
			expect( wrapper.element ).toMatchSnapshot();
		} );

		test( 'nav bar does not disappear when show more is clicked', async () => {
			setupEntriesApiStub();

			const wrapper = await mountEntries( { listId: 12345 } );

			await flushPromises();

			await findShowMoreButton( wrapper ).trigger( 'click' );

			expect( wrapper.element ).toMatchSnapshot();
		} );
	} );

	describe( 'store state reset on re-render', () => {

		async function mountEntriesWithPinia( pinia, props = {} ) {
			const Entries = ( await import( ENTRIES_PATH ) ).default;
			return mount( Entries, {
				props: withView( props ),
				global: { plugins: [ pinia ] }
			} );
		}

		test( 'clears stale store data synchronously when mounted for a different view', async () => {
			// Prime the store with data that would be left behind by a previous
			// collection view, as if the pinia store persisted across routes.
			const pinia = createTestingPinia( {
				stubActions: false,
				initialState: {
					readingLists: {
						title: 'Previous Collection',
						description: 'Old description',
						isDefaultList: false,
						isAllItemsView: false,
						listItems: [ { id: 1, title: 'Stale entry' } ],
						listItemsNext: 'stale-continue',
						listItemsAreLoading: false
					}
				}
			} );
			const store = useReadingListsStore( pinia );

			setupAllItemsApiStub();

			// Mount for the all-items view.
			const wrapper = await mountEntriesWithPinia( pinia );

			// resetState() is called synchronously in setup() so the stale title
			// and entries are gone before the first render — they must never
			// appear in the DOM.
			// (listItemsAreLoading stays true because the entries fetch is still in flight.)
			expect( wrapper.vm.title ).toBe( '' );
			expect( store.listItems ).toEqual( [] );
			expect( store.listItemsNext ).toBe( null );
			expect( store.listItemsAreLoading ).toBe( true );
			expect( wrapper.find( '.reading-lists-item' ).exists() ).toBe( false );
			expect( wrapper.find( '.reading-lists-title' ).exists() ).toBe( false );

			wrapper.unmount();
		} );

		test( 'does not flash a stale collection title when navigating to all items', async () => {
			const pinia = createTestingPinia( { stubActions: false } );
			const store = useReadingListsStore( pinia );

			// First view: a specific collection.
			setupEntriesApiStub();
			const collectionWrapper = await mountEntriesWithPinia( pinia, { listId: 12345 } );
			await flushPromises();

			expect( collectionWrapper.vm.title ).toBe( 'Example list' );
			expect( store.isDefaultList ).toBe( false );
			collectionWrapper.unmount();

			// Navigate to the all-items view. App.vue uses :key="$route.path" so
			// Entries is fully unmounted and remounted, re-running setup().
			setupAllItemsApiStub();
			const allItemsWrapper = await mountEntriesWithPinia( pinia );

			// resetState() has run synchronously in setup() — the stale title is
			// cleared before any async fetch starts, so it can never flicker in.
			// (For the all-items path fetchListInfo has no await so listInfoIsLoading is
			// already false; listItemsAreLoading confirms the entries fetch is in flight.)
			expect( allItemsWrapper.vm.title ).toBe( '' );
			expect( store.listItemsAreLoading ).toBe( true );
			expect( allItemsWrapper.find( '.reading-lists-title' ).exists() ).toBe( false );

			await flushPromises();

			// After loading completes, the all-items view has no title.
			expect( allItemsWrapper.vm.title ).toBe( '' );
			expect( store.isAllItemsView ).toBe( true );
			allItemsWrapper.unmount();
		} );

		test( 'resets isAllItemsView when navigating from all items to a collection', async () => {
			const pinia = createTestingPinia( { stubActions: false } );
			const store = useReadingListsStore( pinia );

			// First view: all items.
			setupAllItemsApiStub();
			const allItemsWrapper = await mountEntriesWithPinia( pinia );
			await flushPromises();

			expect( store.isAllItemsView ).toBe( true );
			allItemsWrapper.unmount();

			// Navigate to a specific collection.
			setupEntriesApiStub();
			const collectionWrapper = await mountEntriesWithPinia( pinia, { listId: 12345 } );

			// resetState() has run — isAllItemsView is cleared before any fetch.
			expect( store.isAllItemsView ).toBe( false );
			expect( store.isDefaultList ).toBe( true );
			expect( collectionWrapper.vm.listInfoIsLoading ).toBe( true );

			await flushPromises();

			// After loading: the collection's metadata is populated.
			expect( collectionWrapper.vm.title ).toBe( 'Example list' );
			expect( store.isDefaultList ).toBe( false );
			expect( store.isAllItemsView ).toBe( false );
			collectionWrapper.unmount();
		} );

		test( 'ignores responses for a previous view that arrive after navigation', async () => {
			const pinia = createTestingPinia( { stubActions: false } );
			const store = useReadingListsStore( pinia );
			const staleList = createDeferred();
			const staleEntries = createDeferred();
			const currentEntries = createDeferred();
			vi.spyOn( api, 'getList' ).mockReturnValueOnce( staleList.promise );
			vi.spyOn( api, 'getEntries' )
				.mockReturnValueOnce( staleEntries.promise )
				.mockReturnValueOnce( currentEntries.promise );

			// First view: a collection. Leave its requests pending and navigate away.
			const collectionWrapper = await mountEntriesWithPinia( pinia, { listId: 12345 } );
			collectionWrapper.unmount();

			// Second view: all items. Its entries request is also pending.
			const allItemsWrapper = await mountEntriesWithPinia( pinia );
			await flushPromises();

			// The responses for the first view arrive while the second view loads.
			staleList.resolve( { id: 12345, name: 'Stale list', description: 'Stale', default: false } );
			staleEntries.resolve( {
				entries: [ { id: 999, title: 'Stale entry', url: '/wiki/Stale_entry' } ],
				next: 'stale-continue'
			} );
			await flushPromises();

			expect( store.title ).toBe( '' );
			expect( store.description ).toBe( '' );
			expect( store.isAllItemsView ).toBe( true );
			expect( store.listItems ).toEqual( [] );
			expect( store.listItemsNext ).toBe( null );
			// The second view is still loading, so the progress bar stays visible.
			expect( store.listItemsAreLoading ).toBe( true );
			expect( allItemsWrapper.find( '.cdx-progress-bar' ).exists() ).toBe( true );

			const currentEntry = { id: 1, title: 'Current entry', url: '/wiki/Current_entry' };
			currentEntries.resolve( { entries: [ currentEntry ], next: null } );
			await flushPromises();

			expect( store.listItems ).toEqual( [ currentEntry ] );
			expect( store.listItemsAreLoading ).toBe( false );
			allItemsWrapper.unmount();
		} );

		test( 'ignores errors for a previous view that arrive after navigation', async () => {
			mw.errorLogger = { logError: vi.fn() };
			const pinia = createTestingPinia( { stubActions: false } );
			const store = useReadingListsStore( pinia );
			const staleList = createDeferred();
			const staleEntries = createDeferred();
			vi.spyOn( api, 'getList' ).mockReturnValueOnce( staleList.promise );
			vi.spyOn( api, 'getEntries' ).mockReturnValueOnce( staleEntries.promise );

			const collectionWrapper = await mountEntriesWithPinia( pinia, { listId: 12345 } );
			collectionWrapper.unmount();

			setupAllItemsApiStub();
			const allItemsWrapper = await mountEntriesWithPinia( pinia );
			await flushPromises();

			staleList.reject( 'readinglists-db-error-no-such-list' );
			staleEntries.reject( new Error( 'Stale request failed' ) );
			await flushPromises();

			expect( store.error ).toBe( '' );
			expect( mw.errorLogger.logError ).not.toHaveBeenCalled();
			expect( allItemsWrapper.find( '.reading-lists-error-message' ).exists() ).toBe( false );
			allItemsWrapper.unmount();
		} );
	} );

	describe( 'deleting a collection', () => {
		let NavigationBar, DeleteCollectionDialog;

		beforeEach( async () => {
			mw.user.getName = vi.fn( () => 'testuser' );
			mw.errorLogger = { logError: vi.fn() };
			vi.spyOn( mw, 'msg' ).mockImplementation(
				( key, param ) => ( i18n[ key ] || key ).replace( '$1', () => param )
			);
			NavigationBar = ( await import( NAVIGATION_BAR_PATH ) ).default;
			DeleteCollectionDialog = ( await import( DELETE_DIALOG_PATH ) ).default;
		} );

		// Mounts the custom collection from the list fixture, with the nav bar rendered,
		// and opens the delete dialog the way the nav bar does.
		async function mountWithDialogOpen() {
			setupEntriesApiStub();
			const wrapper = await mountEntries( { listId: 12345 } );
			await flushPromises();

			wrapper.findComponent( NavigationBar ).vm.$emit( 'delete-collection' );
			await nextTick();
			return wrapper;
		}

		test( 'opens the dialog with the collection name when the nav bar asks for it', async () => {
			const wrapper = await mountWithDialogOpen();

			const dialog = wrapper.findComponent( DeleteCollectionDialog );
			expect( dialog.exists() ).toBe( true );
			expect( dialog.get( '.cdx-dialog__header__title' ).text() ).toBe( 'Delete "Example list"?' );
			expect( dialog.props( 'isDeleting' ) ).toBe( false );
		} );

		test( 'closes on cancel and can be opened again', async () => {
			const wrapper = await mountWithDialogOpen();

			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'close' );
			await nextTick();
			expect( wrapper.findComponent( DeleteCollectionDialog ).exists() ).toBe( false );

			wrapper.findComponent( NavigationBar ).vm.$emit( 'delete-collection' );
			await nextTick();
			expect( wrapper.findComponent( DeleteCollectionDialog ).exists() ).toBe( true );
		} );

		test( 'deletes the list and goes to the collections view on mobile', async () => {
			vi.spyOn( window, 'innerWidth', 'get' ).mockReturnValue( 375 );
			const deleteList = vi.spyOn( api, 'deleteList' ).mockResolvedValue( {} );
			const push = vi.spyOn( useRouter(), 'push' );
			const wrapper = await mountWithDialogOpen();

			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'confirm' );
			await flushPromises();

			expect( deleteList ).toHaveBeenCalledWith( 12345 );
			expect( push ).toHaveBeenCalledWith( '/collections' );
			expect( mw.notify ).toHaveBeenCalledWith(
				'Collection "Example list" was deleted.',
				{ type: 'notice' }
			);
			expect( wrapper.findComponent( DeleteCollectionDialog ).exists() ).toBe( false );
		} );

		test( 'notifies with the deleted collection name after returning to all items', async () => {
			vi.spyOn( api, 'deleteList' ).mockResolvedValue( {} );
			let resolveNavigation;
			const push = vi.spyOn( useRouter(), 'push' ).mockReturnValue( new Promise( ( resolve ) => {
				resolveNavigation = resolve;
			} ) );
			const wrapper = await mountWithDialogOpen();

			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'confirm' );
			await flushPromises();

			expect( push ).toHaveBeenCalledWith( '/' );
			expect( mw.notify ).not.toHaveBeenCalled();

			// Navigating remounts Entries and resets the shared list metadata.
			useReadingListsStore().resetState();
			resolveNavigation();
			await flushPromises();

			expect( mw.notify ).toHaveBeenCalledWith(
				'Collection "Example list" was deleted.',
				{ type: 'notice' }
			);
		} );

		test( 'keeps the dialog mounted while the request is pending', async () => {
			let resolveDelete;
			vi.spyOn( api, 'deleteList' ).mockReturnValue( new Promise( ( resolve ) => {
				resolveDelete = resolve;
			} ) );
			const wrapper = await mountWithDialogOpen();

			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'confirm' );
			await nextTick();
			expect( wrapper.findComponent( DeleteCollectionDialog ).props( 'isDeleting' ) ).toBe( true );
			expect( mw.notify ).not.toHaveBeenCalled();

			// Cancel, Escape and backdrop clicks all arrive as close events.
			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'close' );
			await nextTick();
			expect( wrapper.findComponent( DeleteCollectionDialog ).exists() ).toBe( true );

			resolveDelete( {} );
			await flushPromises();
			expect( wrapper.findComponent( DeleteCollectionDialog ).exists() ).toBe( false );
		} );

		test( 'shows a localized message when the request fails', async () => {
			// Fail on the first call then succeed on the second.
			let callCount = 0;
			vi.spyOn( api, 'deleteList' ).mockImplementation( () => {
				callCount++;
				return callCount === 1 ? Promise.reject( 'http' ) : new Promise( () => {} );
			} );

			const push = vi.spyOn( useRouter(), 'push' );
			const wrapper = await mountWithDialogOpen();

			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'confirm' );
			await flushPromises();

			const message = wrapper.get( '.reading-lists-error-message' ).text();
			expect( message ).toBe( i18n[ 'readinglists-customlists-delete-collection-error' ] );
			expect( message ).not.toContain( 'http' );
			expect( mw.errorLogger.logError ).toHaveBeenCalledWith(
				new Error( 'Failed to delete collection: http' ),
				'error.readinglists'
			);
			expect( push ).not.toHaveBeenCalled();
			expect( mw.notify ).not.toHaveBeenCalled();
			// The collection and its navigation stay on screen so the user can retry.
			expect( wrapper.findComponent( NavigationBar ).exists() ).toBe( true );
			expect( wrapper.findComponent( DeleteCollectionDialog ).exists() ).toBe( false );

			// Retrying clears the message while the new request runs.
			wrapper.findComponent( NavigationBar ).vm.$emit( 'delete-collection' );
			await nextTick();
			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'confirm' );
			await nextTick();

			expect( wrapper.find( '.reading-lists-error-message' ).exists() ).toBe( false );
		} );

		test( 'shows the same message when the list was already deleted elsewhere', async () => {
			vi.spyOn( api, 'deleteList' ).mockRejectedValue( 'readinglists-db-error-list-deleted' );
			const wrapper = await mountWithDialogOpen();

			wrapper.findComponent( DeleteCollectionDialog ).vm.$emit( 'confirm' );
			await flushPromises();

			expect( wrapper.get( '.reading-lists-error-message' ).text() )
				.toBe( i18n[ 'readinglists-customlists-delete-collection-error' ] );
			expect( wrapper.findComponent( NavigationBar ).exists() ).toBe( true );
		} );
	} );

	describe( 'when the list does not load', () => {
		beforeEach( () => {
			mw.errorLogger = { logError: vi.fn() };
			vi.spyOn( mw, 'msg' ).mockImplementation( ( key ) => i18n[ key ] || key );
		} );

		test( 'shows the error under the navigation bar', async () => {
			api.stubApi( { get: vi.fn( () => Promise.reject( 'http' ) ) } );
			const NavigationBar = ( await import( NAVIGATION_BAR_PATH ) ).default;

			const wrapper = await mountEntries( { listId: 12345 } );
			await flushPromises();

			const navigationBar = wrapper.findComponent( NavigationBar );
			const message = wrapper.get( '.cdx-message--error' );
			expect( navigationBar.exists() ).toBe( true );
			expect( message.text() ).toBe( i18n[ 'readinglists-special-error-generic' ] );
			// The message comes directly after the navigation bar.
			const nextElement = navigationBar.element.nextElementSibling;
			expect( nextElement.contains( message.element ) ).toBe( true );
			expect( wrapper.find( '.reading-lists-items-wrapper' ).exists() ).toBe( false );
		} );

		test.each( [
			[ 'an unknown error code', 'foo', new Error( 'Failed to load reading list: foo' ) ],
			[ 'an Error object', new TypeError( 'bad' ), new TypeError( 'bad' ) ]
		] )( 'shows the friendly message and logs %s', async ( _, rejection, logged ) => {
			api.stubApi( { get: vi.fn( () => Promise.reject( rejection ) ) } );

			const wrapper = await mountEntries( { listId: 12345 } );
			await flushPromises();

			expect( wrapper.get( '.cdx-message--error' ).text() )
				.toBe( i18n[ 'readinglists-special-error-generic' ] );
			expect( mw.errorLogger.logError ).toHaveBeenCalledWith( logged, 'error.readinglists' );
		} );

		test( 'shows the "not found" message for a list that belongs to another user', async () => {
			api.stubApi( {
				get: vi.fn( () => Promise.reject( 'readinglists-db-error-not-own-list' ) )
			} );

			const wrapper = await mountEntries( { listId: 12345 } );
			await flushPromises();

			expect( wrapper.get( '.cdx-message--error' ).text() )
				.toBe( i18n[ 'readinglists-special-error-list-not-found' ] );
			expect( mw.errorLogger.logError ).not.toHaveBeenCalled();
		} );

	} );
} );
