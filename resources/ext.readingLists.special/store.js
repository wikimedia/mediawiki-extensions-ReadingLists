const { defineStore } = require( 'pinia' );
const { ref } = require( 'vue' );
const api = require( 'ext.readingLists.api' );
const { useIsMobileResolution } = require( 'ext.readingLists.common' );

const LIST_NOT_FOUND_ERRORS = [
	'badinteger',
	'readinglists-db-error-no-such-list',
	'readinglists-db-error-not-own-list',
	'readinglists-db-error-list-deleted'
];

/**
 * Central store for the Special:Saved page.
 */
const useReadingListsStore = defineStore( 'readingLists', () => {

	// State. ------------------------------------------------------------------

	// Current list metadata.
	const listId = ref( /** @type {number|null} */ ( null ) );
	const title = ref( '' );
	const description = ref( '' );
	const isDefaultList = ref( true );
	const isAllItemsView = ref( false );
	const isAllCollectionsView = ref( false );
	const isCollectionView = ref( false );
	const listInfoIsLoading = ref( true );

	// Current list.
	const listItems = ref( /** @type {import('../types.js').RenderedCollection[]} */ ( [] ) );
	const listItemsNext = ref( null );
	const listItemsSort = ref( 'updated' );
	const listItemsDirection = ref( 'descending' );
	const listItemsAreLoading = ref( true );

	// Page-wide state.
	// Used to determine if items are shown in a list view (as opposed to a grid view).
	const isMobileResolution = useIsMobileResolution();

	// Page-wide error message.
	const error = ref( '' );

	// Unique ID for each iteration of ListItems.vue. Gets checked when list info
	// and listItems are fetched to ensure that the response is for the current view.
	let currentViewId = 0;

	// Actions. ----------------------------------------------------------------

	/**
	 * Reset all view-specific state before loading a new route.
	 *
	 * @param {string} view The current view: 'all_items', 'all_collections' or 'collection'
	 * @param {number|null} listIdParam The ID of the list being viewed
	 */
	function resetState( view, listIdParam ) {
		currentViewId++;

		listId.value = listIdParam || null;
		title.value = '';
		description.value = '';
		listInfoIsLoading.value = true;
		isDefaultList.value = true;

		isAllItemsView.value = view === 'all_items';
		isAllCollectionsView.value = view === 'all_collections';
		isCollectionView.value = view === 'collection';

		listItems.value = [];
		listItemsNext.value = null;
		listItemsSort.value = 'updated';
		listItemsDirection.value = 'descending';
		listItemsAreLoading.value = true;

		error.value = '';
	}

	/**
	 * Set the page-wide error message.
	 *
	 * @param {string|Error} err
	 */
	function handleError( err ) {
		if ( typeof err === 'string' && LIST_NOT_FOUND_ERRORS.includes( err ) ) {
			error.value = mw.msg( 'readinglists-special-error-list-not-found' );
		} else {
			mw.errorLogger.logError(
				err instanceof Error ? err : new Error( `Failed to load reading list: ${ err }` ),
				'error.readinglists'
			);
			error.value = mw.msg( 'readinglists-special-error-generic' );
		}
	}

	/**
	 * Fetch metadata for the currently viewed list.
	 *
	 * @param {Object|null} imported Imported list data, if any
	 */
	async function fetchListInfo( imported ) {
		const requestViewId = currentViewId;
		listInfoIsLoading.value = true;

		// An imported list is shown in the collection view but isn't one of the
		// user's own collections, so it must not get collection-only features.
		if ( imported ) {
			isCollectionView.value = false;
		}

		try {
			if ( imported || listId.value ) {
				// listId.value is only read here when `imported` is falsy, and the
				// outer `if` guarantees it is non-null in that case.
				const list = imported || await api.getList( /** @type {number} */ ( listId.value ) );

				if ( requestViewId !== currentViewId ) {
					return;
				}

				if ( list.error !== undefined ) {
					throw list.error;
				}

				title.value = list.name;
				description.value = list.description;
				isDefaultList.value = !!list.default;
			} else {
				isDefaultList.value = false;
			}
		} catch ( err ) {
			if ( requestViewId === currentViewId ) {
				// @ts-ignore
				handleError( err );
			}
		} finally {
			if ( requestViewId === currentViewId ) {
				listInfoIsLoading.value = false;
			}
		}
	}

	/**
	 * Fetch the next page of listItems for the current view and add them to the list.
	 *
	 * @param {import('../types.js').ImportedLists|null} imported Imported list data, if any
	 * @param {number} limit The number of listItems to fetch from the API
	 */
	async function fetchListItems( imported, limit ) {
		const requestViewId = currentViewId;
		listItemsAreLoading.value = true;

		try {
			/** @type {import('../types.js').RenderedCollection[]} */let newListItems;
			let newNext = null;

			if ( isAllCollectionsView.value ) {
				// Avoid stale collection item counts from session cache.
				const lists = await api.getListsAll( { skipCache: true } );
				newListItems = lists.map( ( { name, id, size } ) => (
					{
						id,
						title: name,
						// @ts-ignore https://github.com/wikimedia/typescript-types/pull/72
						description: mw.msg( 'readinglists-total-articles', mw.language.convertNumber( size ) ),
						url: mw.util.getUrl( api.getCollectionUrl( `${ id }`, name ) )
					}
				) );
			} else if ( imported === null ) {
				const query = await api.getEntries(
					listId.value,
					listItemsSort.value,
					listItemsDirection.value,
					limit,
					listItemsNext.value,
					[ '@local' ]
				);
				newListItems = query.entries;
				newNext = query.next;
			} else if ( imported.error !== undefined ) {
				return;
			} else {
				newListItems = imported.list.slice();

				if ( listItemsSort.value === 'name' ) {
					newListItems.sort( ( a, b ) => a.title.localeCompare( b.title ) );
				}

				if ( listItemsDirection.value === 'descending' ) {
					newListItems.reverse();
				}
			}

			if ( requestViewId !== currentViewId ) {
				return;
			}

			listItems.value.push( ...newListItems );
			listItemsNext.value = newNext;
		} catch ( err ) {
			if ( requestViewId === currentViewId ) {
				// @ts-ignore
				handleError( err );
			}
		} finally {
			if ( requestViewId === currentViewId ) {
				listItemsAreLoading.value = false;
			}
		}
	}

	return {
		// State.
		listId,
		title,
		description,
		listInfoIsLoading,
		isDefaultList,
		isAllItemsView,
		isAllCollectionsView,
		isCollectionView,
		listItems,
		listItemsNext,
		listItemsSort,
		listItemsDirection,
		listItemsAreLoading,
		isMobileResolution,
		error,
		// Actions.
		resetState,
		fetchListInfo,
		fetchListItems
	};
} );

module.exports = exports = { useReadingListsStore };
