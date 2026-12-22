// Note that this selector targets different elements in Vector 2022 and MinervaNeue:
// - In Vector 2022, it's the list item element for the bookmark menu item
// - In MinervaNeue, it's the anchor element within that list item
const BOOKMARK_WRAPPER_SELECTOR = '#ca-bookmark';
const STORAGE_KEY_IMPRESSION = 'we-reading-list-cta-pulsating-dot-impression';
const { ReadingListsMinervaCTAShowDot } = require( './config.json' );

/**
 * @param {HTMLElement} bookmarkWrapper
 */
function setUpPulsatingDot( bookmarkWrapper ) {
	bookmarkWrapper.classList.add( 'mw-pulsating-dot' );
	bookmarkWrapper.addEventListener( 'click', () => {
		// Set expiry to ~3 months since we intend to show the dot for 2.
		mw.storage.set( STORAGE_KEY_IMPRESSION, '1', 60 * 60 * 24 * 90 );
		bookmarkWrapper.classList.remove( 'mw-pulsating-dot' );
	}, { once: true } );
}

function initializePulsatingDot() {
	const bookmarkWrapper = document.querySelector( BOOKMARK_WRAPPER_SELECTOR );

	if (
		ReadingListsMinervaCTAShowDot &&
		mw.storage.get( STORAGE_KEY_IMPRESSION ) !== '1' &&
		bookmarkWrapper instanceof HTMLElement
	) {
		return mw.loader.using( [ 'mediawiki.pulsatingdot' ] )
			.then( () => {
				setUpPulsatingDot( bookmarkWrapper );
			} )
			.catch( ( /** @type {string} */error ) => {
				mw.errorLogger.logError(
					new Error( 'Error loading mediawiki.pulsatingdot module:' + error ),
					'error.readinglists'
				);
			} );
	}

	return Promise.resolve();
}

module.exports = { initializePulsatingDot };
