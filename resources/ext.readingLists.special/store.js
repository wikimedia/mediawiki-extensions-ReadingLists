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

	// Current-list metadata.
	const listId = ref( null );
	const title = ref( '' );
	const description = ref( '' );
	const loadingInfo = ref( true );
	const isDefaultList = ref( true );
	const isAllListItems = ref( false );
	const isCollections = ref( false );

	// Page-wide state.
	// Whether items are shown in a list view (as opposed to a grid view).
	const isListView = useIsMobileResolution();

	// Page-wide error message.
	const error = ref( '' );

	// Actions. ----------------------------------------------------------------

	/**
	 * Reset all view-specific state before loading a new route.
	 *
	 * @param {boolean} isCollectionsParam Whether this is the list of all collections
	 * @param {number|null} listIdParam The ID of the list being viewed
	 */
	function resetState( isCollectionsParam, listIdParam ) {
		listId.value = listIdParam || null;
		title.value = '';
		description.value = '';
		loadingInfo.value = true;
		isDefaultList.value = true;
		isAllListItems.value = false;
		isCollections.value = isCollectionsParam || false;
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
		loadingInfo.value = true;

		try {
			if ( imported || listId.value ) {
				const list = imported || await api.getList( listId.value );

				if ( list.error !== undefined ) {
					throw list.error;
				}

				title.value = list.name;
				description.value = list.description;
				isDefaultList.value = !!list.default;
			} else if ( isCollections.value ) {
				isDefaultList.value = false;
				isAllListItems.value = false;
			} else {
				isDefaultList.value = false;
				isAllListItems.value = true;
			}
		} catch ( err ) {
			handleError( err );
		} finally {
			loadingInfo.value = false;
		}
	}

	return {
		// State.
		listId,
		title,
		description,
		loadingInfo,
		isDefaultList,
		isAllListItems,
		isCollections,
		isListView,
		error,

		// Actions.
		resetState,
		handleError,
		fetchListInfo
	};
} );

module.exports = exports = { useReadingListsStore };
