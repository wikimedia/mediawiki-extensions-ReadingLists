import api from '../../../resources/ext.readingLists.api/index.js';
import { resetMockSession, session } from 'mediawiki.storage';
const SETUP = require( '../fixtures/setup.json' );
const LISTS = require( '../fixtures/lists.json' );
const LISTS2 = require( '../fixtures/lists2.json' );
const LISTS2_WITH_TITLE = require( '../fixtures/lists2-with-title.json' );
const LIST = require( '../fixtures/list.json' );
const DEFAULTLIST = require( '../fixtures/defaultlist.json' );
const ENTRIES = require( '../fixtures/entries.json' );
const ENTRIES2 = require( '../fixtures/entries2.json' );
const PAGES = require( '../fixtures/pages.json' );
const CREATEENTRY = require( '../fixtures/createentry.json' );
const DELETEENTRY = require( '../fixtures/deleteentry.json' );

function translateList( list ) {
	if ( list.default ) {
		return {
			...list,
			name: mw.msg( 'readinglists-default-title' ),
			description: mw.msg( 'readinglists-default-description' )
		};
	}

	return list;
}

function entryToPage( entry ) {
	let meta;
	let redirectTitle;
	let displayTitle;

	if ( Object.prototype.hasOwnProperty.call( entry, 'pageid' ) ) {
		meta = PAGES.query.pages.find( ( page ) => page.pageid === entry.pageid );
	} else {
		// Mirror the source's normalize-then-redirect resolution using the
		// fixture's own normalized/redirects data rather than hardcoding titles.
		let title = entry.title;
		const normalized = ( PAGES.query.normalized || [] )
			.find( ( normal ) => normal.from === title );
		if ( normalized !== undefined ) {
			title = normalized.to;
		}

		// The displayed title stays as the original (source) title.
		displayTitle = title;

		let lookupTitle = title;
		const redirect = ( PAGES.query.redirects || [] )
			.find( ( r ) => r.from === title );
		if ( redirect !== undefined ) {
			redirectTitle = redirect.to;
			lookupTitle = redirect.to;
		}

		meta = PAGES.query.pages.find( ( page ) => page.title === lookupTitle );
	}

	if ( meta === undefined ) {
		return {
			id: entry.id,
			project: entry.project,
			title: entry.title || `#${ entry.pageid }`,
			description: null,
			thumbnail: null,
			url: null,
			missing: true
		};
	}

	return {
		id: entry.id,
		project: entry.project,
		redirectTitle,
		title: redirectTitle ? displayTitle : meta.title,
		description: meta.description || null,
		thumbnail: meta.thumbnail && meta.thumbnail.source || null,
		// mw.util.getUrl is an unmocked vi.fn() in the bulk tests, so it
		// returns undefined and the url falls back to the page's canonicalurl.
		url: meta.canonicalurl,
		missing: meta.pageid === null
	};
}

describe( 'setup', () => {
	test( 'returns inserted list', async () => {
		api.stubApi( {
			postWithEditToken: vi.fn( ( { action, command } ) => {
				if ( action === 'readinglists' && command === 'setup' ) {
					return SETUP;
				}
			} )
		} );

		const response = await api.setup();
		expect( response ).toStrictEqual( SETUP );
	} );
} );

describe( 'getLists', () => {
	test( 'requests the maximum page size by default', async () => {
		const get = vi.fn().mockResolvedValue( LISTS );
		api.stubApi( { get } );

		const response = await api.getLists();
		expect( get ).toHaveBeenCalledWith( expect.objectContaining( {
			action: 'query',
			meta: 'readinglists',
			rllimit: 'max'
		} ) );
		expect( response ).toStrictEqual( {
			lists: LISTS.query.readinglists.map( translateList ),
			next: LISTS.continue.rlcontinue
		} );
	} );

	test( 'paginates with continue token and an explicit limit', async () => {
		const continueToken = LISTS.continue.rlcontinue;
		const get = vi.fn().mockResolvedValue( LISTS2 );
		api.stubApi( { get } );

		const response = await api.getLists( 'name', 'ascending', 12, continueToken );
		expect( get ).toHaveBeenCalledWith( expect.objectContaining( {
			action: 'query',
			meta: 'readinglists',
			rllimit: 12,
			rlcontinue: continueToken
		} ) );
		expect( response ).toStrictEqual( {
			lists: LISTS2.query.readinglists.map( translateList ),
			next: null
		} );
	} );

	test( 'sets up default list if missing', async () => {
		let isSetup = false;

		api.stubApi( {
			get: vi.fn( ( { action, meta } ) => {
				if ( action === 'query' && meta === 'readinglists' ) {
					if ( isSetup ) {
						return LISTS;
					} else {
						// eslint-disable-next-line no-throw-literal
						throw 'readinglists-db-error-not-set-up';
					}
				}
			} ),
			postWithEditToken: vi.fn( ( { action, command } ) => {
				if ( action === 'readinglists' && command === 'setup' ) {
					isSetup = true;
					return SETUP;
				}
			} )
		} );

		const response = await api.getLists();
		expect( response ).toStrictEqual( {
			lists: LISTS.query.readinglists.map( translateList ),
			next: LISTS.continue.rlcontinue
		} );
	} );

	test( 'throws on unhandled error', async () => {
		const values = [ 'name', 'updated' ];

		api.stubApi( {
			get: vi.fn( ( { action, meta, sort } ) => {
				if ( action === 'query' && meta === 'readinglists' && !values.includes( sort ) ) {
					// eslint-disable-next-line no-throw-literal
					throw 'badvalue';
				}
			} )
		} );

		try {
			await api.getLists( 'foo' );
		} catch ( err ) {
			expect( err ).toBe( 'badvalue' );
		}
	} );
} );

describe( 'getList', () => {
	test( 'returns metadata of one list', async () => {
		const list = LIST.query.readinglists[ 0 ];

		api.stubApi( {
			get: vi.fn( ( { action, meta, rllist } ) => {
				if ( action === 'query' && meta === 'readinglists' && rllist === list.id ) {
					return LIST;
				}
			} )
		} );

		const response = await api.getList( list.id );
		expect( response ).toStrictEqual( list );
	} );

	test( 'translates default list name/description', async () => {
		const defaultList = DEFAULTLIST.query.readinglists[ 0 ];

		api.stubApi( {
			get: vi.fn( ( { action, meta, rllist } ) => {
				if ( action === 'query' && meta === 'readinglists' && rllist === defaultList.id ) {
					return DEFAULTLIST;
				}
			} )
		} );

		const response = await api.getList( defaultList.id );
		expect( response ).toStrictEqual( translateList( defaultList ) );
	} );

	test( 'sets up default list if missing', async () => {
		const firstList = LIST.query.readinglists[ 0 ];
		let isSetup = false;

		api.stubApi( {
			get: vi.fn( ( { action, meta, rllist } ) => {
				if ( action === 'query' && meta === 'readinglists' && rllist === firstList.id ) {
					if ( isSetup ) {
						return LIST;
					} else {
						// eslint-disable-next-line no-throw-literal
						throw 'readinglists-db-error-not-set-up';
					}
				}
			} ),
			postWithEditToken: vi.fn( ( { action, command } ) => {
				if ( action === 'readinglists' && command === 'setup' ) {
					isSetup = true;
					return SETUP;
				}
			} )
		} );

		const response = await api.getList( firstList.id );
		expect( response ).toStrictEqual( translateList( firstList ) );
	} );

	test( 'throws on unhandled error', async () => {
		api.stubApi( {
			get: vi.fn( ( { action, meta, rllist } ) => {
				if ( action === 'query' && meta === 'readinglists' && isNaN( parseInt( rllist ) ) ) {
					// eslint-disable-next-line no-throw-literal
					throw 'badinteger';
				}
			} )
		} );

		try {
			await api.getList( 'oops!' );
		} catch ( err ) {
			expect( err ).toBe( 'badinteger' );
		}
	} );
} );

describe( 'getEntries', () => {
	test( 'returns array of list entries', async () => {
		const listId = ENTRIES.query.readinglistentries[ 0 ].listId;

		api.stubApi( {
			get: vi.fn( ( { action, list, rlelists, titles } ) => {
				if ( action === 'query' ) {
					if ( list === 'readinglistentries' && rlelists === listId ) {
						return ENTRIES;
					} else if ( titles !== undefined ) {
						return PAGES;
					}
				}
			} )
		} );

		const response = await api.getEntries( listId, 'name', 'ascending', 4, null );
		expect( response ).toStrictEqual( {
			entries: ENTRIES.query.readinglistentries.map( entryToPage ),
			next: ENTRIES.continue.rlecontinue
		} );
	} );

	test( 'paginates with continue token', async () => {
		const listId = ENTRIES.query.readinglistentries[ 0 ].listId;

		api.stubApi( {
			get: vi.fn( ( { action, list, rlelists, titles } ) => {
				if ( action === 'query' ) {
					if ( list === 'readinglistentries' && rlelists === listId ) {
						return ENTRIES2;
					} else if ( titles !== undefined ) {
						return PAGES;
					}
				}
			} )
		} );

		const response = await api.getEntries( listId, 'name', 'ascending', 4, ENTRIES.continue.rlecontinue );
		expect( response ).toStrictEqual( {
			entries: ENTRIES2.query.readinglistentries.map( entryToPage ),
			next: null
		} );
	} );

	test( 'sets up default list if missing', async () => {
		const listId = ENTRIES.query.readinglistentries[ 0 ].listId;
		let isSetup = false;

		api.stubApi( {
			get: vi.fn( ( { action, list, rlelists, titles } ) => {
				if ( action === 'query' ) {
					if ( list === 'readinglistentries' && rlelists === listId ) {
						if ( isSetup ) {
							return ENTRIES;
						} else {
							// eslint-disable-next-line no-throw-literal
							throw 'readinglists-db-error-not-set-up';
						}
					} else if ( titles !== undefined ) {
						return PAGES;
					}
				}
			} ),
			postWithEditToken: vi.fn( ( { action, command } ) => {
				if ( action === 'readinglists' && command === 'setup' ) {
					isSetup = true;
					return SETUP;
				}
			} )
		} );

		const response = await api.getEntries( listId, 'name', 'ascending', 4, null );
		expect( response ).toStrictEqual( {
			entries: ENTRIES.query.readinglistentries.map( entryToPage ),
			next: ENTRIES.continue.rlecontinue
		} );
	} );

	test( 'throws on unhandled error', async () => {
		api.stubApi( {
			get: vi.fn( ( { action, list, rlelists } ) => {
				if ( action === 'query' && list === 'readinglistentries' && isNaN( parseInt( rlelists ) ) ) {
					// eslint-disable-next-line no-throw-literal
					throw 'badinteger';
				}
			} )
		} );

		try {
			await api.getEntries( 'oops!' );
		} catch ( err ) {
			expect( err ).toBe( 'badinteger' );
		}
	} );

} );

describe( 'getPagesFromManifest', () => {
	const project = 'https://en.wikipedia.org';
	const manifest = [
		...ENTRIES.query.readinglistentries,
		...ENTRIES2.query.readinglistentries
	].map( ( entry ) => ( { id: entry.id, project, title: entry.title } ) );

	test( 'returns array of page metadata', async () => {
		api.stubApi( {
			get: vi.fn( ( { action, titles } ) => {
				if ( action === 'query' ) {
					const parts = titles.split( '|' );

					for ( let i = 0; i < manifest.length; i++ ) {
						if ( parts[ i ] !== manifest[ i ].title ) {
							return {};
						}
					}

					return PAGES;
				}
			} )
		} );

		const response = await api.getPagesFromManifest( 'http://localhost', manifest );
		expect( response ).toStrictEqual( manifest.map( ( entry ) => entryToPage( {
			...entry,
			project: 'http://localhost'
		} ) ) );
	} );

	test( 'transforms language code to url', async () => {
		api.stubApi( {
			get: vi.fn( ( { action, titles }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					const parts = titles.split( '|' );

					for ( let i = 0; i < manifest.length; i++ ) {
						if ( parts[ i ] !== manifest[ i ].title ) {
							return {};
						}
					}

					return PAGES;
				}
			} )
		} );

		const response = await api.getPagesFromManifest( 'en', manifest );
		expect( response ).toStrictEqual( manifest.map( entryToPage ) );
	} );

	test( 'resolves page ids to titles', async () => {
		const manifest2 = PAGES.query.pages.map( ( { pageid }, i ) => ( {
			id: i + 1,
			pageid: pageid || 1
		} ) );

		api.stubApi( {
			get: vi.fn( ( { action, pageids }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					const parts = pageids.split( '|' ).map( ( id ) => parseInt( id ) );

					for ( let i = 0; i < manifest2.length; i++ ) {
						if ( parts[ i ] !== manifest2[ i ].pageid ) {
							return {};
						}
					}

					return PAGES;
				}
			} )
		} );

		const response = await api.getPagesFromManifest( project, manifest2 );
		expect( response ).toStrictEqual( PAGES.query.pages.map( ( page, i ) => entryToPage( {
			id: i + 1,
			project,
			pageid: page.pageid || 1
		} ) ) );
	} );

	test( 'matches entries by title when API response has no normalized or redirects data', async () => {
		const entries = [ { id: 9, title: 'Sleep' } ];

		api.stubApi( {
			get: vi.fn( ( { action }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					return {
						batchcomplete: true,
						query: {
							pages: [ {
								pageid: 567,
								ns: 0,
								title: 'Sleep',
								canonicalurl: `${ project }/wiki/Sleep`
							} ]
						}
					};
				}
			} )
		} );

		const result = await api.getPagesFromManifest( project, entries );
		expect( result[ 0 ] ).toMatchObject( { id: 9, title: 'Sleep', missing: false } );
	} );

	test( 'resolves entry title through normalization and redirect', async () => {
		const entries = [ { id: 1, title: 'New_York_New_York' } ];

		api.stubApi( {
			get: vi.fn( ( { action }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					return {
						batchcomplete: true,
						query: {
							normalized: [ { from: 'New_York_New_York', to: 'New York New York' } ],
							redirects: [ { from: 'New York New York', to: 'New York City' } ],
							pages: [ {
								pageid: 645042,
								ns: 0,
								title: 'New York City',
								canonicalurl: `${ project }/wiki/New_York_City`
							} ]
						}
					};
				}
			} )
		} );

		const result = await api.getPagesFromManifest( project, entries );
		// The original (redirect source) title is displayed, the redirect
		// target is surfaced separately, and the resolved page's metadata is
		// preserved rather than treating the entry as missing.
		expect( result[ 0 ] ).toMatchObject( {
			id: 1,
			title: 'New York New York',
			redirectTitle: 'New York City',
			url: `${ project }/wiki/New_York_City`,
			missing: false
		} );
	} );

	test( 'points a redirected entry\'s url back to the original page', async () => {
		const entries = [ { id: 1, title: 'New_York_New_York' } ];
		const redirectUrl = `${ project }/w/index.php?title=New_York_New_York&redirect=no`;

		mw.util.getUrl.mockReturnValueOnce( redirectUrl );
		api.stubApi( {
			get: vi.fn( ( { action }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					return {
						batchcomplete: true,
						query: {
							normalized: [ { from: 'New_York_New_York', to: 'New York New York' } ],
							redirects: [ { from: 'New York New York', to: 'New York City' } ],
							pages: [ {
								pageid: 645042,
								ns: 0,
								title: 'New York City',
								canonicalurl: `${ project }/wiki/New_York_City`
							} ]
						}
					};
				}
			} )
		} );

		const result = await api.getPagesFromManifest( project, entries );

		// The url is built from the redirect source (the page the user bookmarked)
		// with redirect=no, not from the resolved target's canonicalurl.
		expect( mw.util.getUrl ).toHaveBeenCalledWith(
			'New York New York',
			{ redirect: 'no' }
		);
		expect( result[ 0 ].url ).toBe( redirectUrl );
	} );

	test( 'returns fallback on error', async () => {
		api.stubApi( {
			get: vi.fn( ( { action }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					// eslint-disable-next-line no-throw-literal
					throw 'whatever';
				}
			} )
		} );

		const response = await api.getPagesFromManifest( project, manifest );
		expect( response ).toStrictEqual( manifest.map( ( page ) => entryToPage( {
			id: page.id,
			project,
			title: page.title,
			pageid: null
		} ) ) );
	} );
} );

describe( 'createEntry', () => {
	test( 'returns inserted entry', async () => {
		const entry = CREATEENTRY.createentry.entry;

		api.stubApi( {
			get: vi.fn( () => ( { query: { readinglists: [] } } ) ),
			postWithEditToken: vi.fn( ( { action, command, list, project, title } ) => {
				if (
					action === 'readinglists' &&
					command === 'createentry' &&
					list === entry.listId &&
					project === '@local' &&
					title === entry.title
				) {
					return Promise.resolve( CREATEENTRY );
				}
			} )
		} );

		const response = await api.createEntry( entry.listId, entry.title );
		expect( response ).toStrictEqual( CREATEENTRY );
	} );
} );

describe( 'deleteEntry', () => {
	test( 'returns success message', async () => {
		const entryId = CREATEENTRY.createentry.entry.id;

		api.stubApi( {
			postWithEditToken: vi.fn( ( { action, command, entry } ) => {
				if ( action === 'readinglists' && command === 'deleteentry' && entry === entryId ) {
					return DELETEENTRY;
				}
			} )
		} );

		const response = await api.deleteEntry( entryId );
		expect( response ).toStrictEqual( DELETEENTRY );
	} );
} );

describe( 'deleteEntryByPageTitle', () => {
	test( 'returns success message', async () => {
		const title = CREATEENTRY.createentry.entry.title;

		api.stubApi( {
			get: vi.fn( () => ( { query: { readinglists: [] } } ) ),
			postWithEditToken: vi.fn( ( { action, command, project, title: pageTitle } ) => {
				if (
					action === 'readinglists' &&
					command === 'deleteentry' &&
					project === '@local' &&
					pageTitle === title
				) {
					return Promise.resolve( DELETEENTRY );
				}
			} )
		} );

		const response = await api.deleteEntryByPageTitle( title );
		expect( response ).toStrictEqual( DELETEENTRY );
	} );

	test( 'deletes entry by title from a specific list', async () => {
		const title = CREATEENTRY.createentry.entry.title;
		const listId = 42;

		api.stubApi( {
			get: vi.fn( () => ( { query: { readinglists: [] } } ) ),
			postWithEditToken: vi.fn( ( { action, command, project, title: pageTitle, list } ) => {
				if (
					action === 'readinglists' &&
					command === 'deleteentry' &&
					project === '@local' &&
					pageTitle === title &&
					list === listId
				) {
					return Promise.resolve( DELETEENTRY );
				}
			} )
		} );

		const response = await api.deleteEntryByPageTitle( title, listId );
		expect( response ).toStrictEqual( DELETEENTRY );
	} );
} );

describe( 'fromBase64', () => {
	const project = 'https://en.wikipedia.org';
	const data = {
		description: 'Is this thing on?',
		list: { en: PAGES.query.pages.map( ( { pageid } ) => pageid || 1 ) },
		size: PAGES.query.pages.length
	};

	test( 'returns entries with resolved pages', async () => {
		api.stubApi( {
			get: vi.fn( ( { action, pageids }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					const parts = pageids.split( '|' ).map( ( id ) => parseInt( id ) );
					const ids = data.list.en;

					for ( let i = 0; i < ids.length; i++ ) {
						if ( parts[ i ] !== ids[ i ] ) {
							return {};
						}
					}

					return PAGES;
				}
			} )
		} );

		const response = await api.fromBase64(
			api.toBase64( data.name, data.description, data.list )
		);
		expect( response ).toStrictEqual( {
			...data,
			name: mw.msg( 'readinglists-no-title' ),
			list: PAGES.query.pages.map( ( page, i ) => entryToPage( {
				id: -1 - i,
				project,
				pageid: page.pageid || 1
			} ) )
		} );
	} );

	test( 'returns error message', async () => {
		const response = await api.fromBase64( 'invalid base64' );
		// jsdom's DOMException and Node.js's global DOMException are different class
		// objects, so instanceof is cross-realm unreliable. Check by name instead.
		expect( response.error ).toMatchObject( { name: 'InvalidCharacterError' } );
	} );

	test( 'rejects project URLs before making requests', async () => {
		const get = vi.fn();
		api.stubApi( { get } );

		const encoded = btoa( JSON.stringify( {
			list: {
				en: [ 1 ],
				'https://example.test': [ 2 ]
			}
		} ) );
		const response = await api.fromBase64( encoded );

		expect( response ).toStrictEqual( { error: 'readinglists-import-error' } );
		expect( get ).not.toHaveBeenCalled();
	} );

	test( 'preserves name when already present in encoded data', async () => {
		api.stubApi( {
			get: vi.fn( ( { action }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					return PAGES;
				}
			} )
		} );

		const encoded = btoa( JSON.stringify( {
			name: 'Custom Name',
			description: 'desc',
			list: { en: PAGES.query.pages.map( ( { pageid } ) => pageid || 1 ) }
		} ) );
		const result = await api.fromBase64( encoded );
		expect( result.name ).toBe( 'Custom Name' );
		expect( result.description ).toBe( 'desc' );
	} );
} );

describe( 'toBase64', () => {
	test( 'returns a base64 string that decodes to the original values', () => {
		const name = 'My List';
		const description = 'A test list';
		const list = { en: [ 1, 2, 3 ] };
		const result = api.toBase64( name, description, list );
		expect( typeof result ).toBe( 'string' );
		expect( JSON.parse( atob( result ) ) ).toStrictEqual( { name, description, list } );
	} );

	test( 'throws on characters outside Latin-1 range in name', () => {
		expect( () => api.toBase64( '中文', 'desc', {} ) ).toThrow();
	} );

	test( 'produces output that fromBase64 can parse back', async () => {
		const project = 'https://en.wikipedia.org';
		const list = { en: PAGES.query.pages.map( ( { pageid } ) => pageid || 1 ) };

		api.stubApi( {
			get: vi.fn( ( { action }, { url } ) => {
				if ( action === 'query' && url === `${ project }/w/api.php` ) {
					return PAGES;
				}
			} )
		} );

		const encoded = api.toBase64( 'Test', 'desc', list );
		const result = await api.fromBase64( encoded );
		expect( result.name ).toBe( 'Test' );
		expect( result.description ).toBe( 'desc' );
		expect( result.list ).toStrictEqual(
			PAGES.query.pages.map( ( page, i ) => entryToPage( {
				id: -1 - i,
				project,
				pageid: page.pageid || 1
			} ) )
		);
		expect( result.size ).toBe( PAGES.query.pages.length );
	} );
} );

describe( 'getListsAll', () => {
	it( 'fetches all pages at the maximum limit and caches the collections', async () => {
		resetMockSession();

		const expectedLists = LISTS.query.readinglists.slice( 1 )
			.concat( LISTS2.query.readinglists );

		const get = vi.fn( ( { rlcontinue } ) => {
			if ( rlcontinue ) {
				return LISTS2;
			} else {
				return LISTS;
			}
		} );
		api.stubApi( { get } );
		expect( await api.getListsAll() ).toStrictEqual( expectedLists );

		expect( get ).toHaveBeenCalledTimes( 2 );
		expect( get ).toHaveBeenNthCalledWith( 1, expect.objectContaining( {
			rlsort: 'updated',
			rldir: 'descending',
			rllimit: 'max',
			rlcontinue: undefined
		} ) );
		expect( get ).toHaveBeenNthCalledWith( 2, expect.objectContaining( {
			rlsort: 'updated',
			rldir: 'descending',
			rllimit: 'max',
			rlcontinue: LISTS.continue.rlcontinue
		} ) );

		// now call again..
		expect( await api.getListsAll() ).toStrictEqual( expectedLists );
		// check that the cache was used and get was not called again
		expect( get ).toHaveBeenCalledTimes( 2 );

		// reset the mock session to clear the cache and run again
		resetMockSession();
		expect( await api.getListsAll() ).toStrictEqual( expectedLists );

		// check that 2 new calls were made after resetting the cache
		expect( get ).toHaveBeenCalledTimes( 4 );
	} );

	it( 'refetches and updates the cache when skipCache is true', async () => {
		resetMockSession();

		const expectedLists = LISTS.query.readinglists.slice( 1 )
			.concat( LISTS2.query.readinglists );
		const get = vi.fn( ( { rlcontinue } ) => ( rlcontinue ? LISTS2 : LISTS ) );
		api.stubApi( { get } );

		// Fill the cache first.
		await api.getListsAll();
		expect( get ).toHaveBeenCalledTimes( 2 );
		session.set.mockClear();

		expect( await api.getListsAll( { skipCache: true } ) ).toStrictEqual( expectedLists );

		// The API was called again, the cache was not read, and the fresh result was stored.
		expect( get ).toHaveBeenCalledTimes( 4 );
		expect( session.get ).toHaveBeenCalledTimes( 1 );
		expect( session.set ).toHaveBeenCalledTimes( 1 );
		expect( JSON.parse( session.set.mock.calls[ 0 ][ 1 ] ) ).toStrictEqual(
			LISTS.query.readinglists.concat( LISTS2.query.readinglists ).map( translateList )
		);
	} );
} );

describe( 'getListsWithTitle', () => {
	beforeEach( () => {
		resetMockSession();
	} );

	it( 'returns lists with the given title', async () => {
		const get = vi.fn( ( { rltitle } ) => {
			if ( rltitle ) {
				return LISTS2_WITH_TITLE;
			} else {
				return LISTS2;
			}
		} );
		api.stubApi( { get } );
		const result = await api.getListsWithTitle( 'Test' );
		const allLists = await api.getListsAll();
		expect( result ).toBeDefined();
		expect( allLists ).toHaveLength( 12 );
		expect( result ).toHaveLength( 1 );
		expect( allLists.includes( result ) );
		expect( get ).toHaveBeenCalled();
	} );
} );

describe( 'createList', () => {
	it( 'requests duplicate rejection when creating a list', async () => {
		const spy = vi.spyOn( api, 'invalidateSessionCache' );
		const response = { create: { id: 42 } };
		const postWithEditToken = vi.fn().mockResolvedValue( response );
		api.stubApi( { postWithEditToken } );

		expect( await api.createList( 'My list' ) ).toEqual( response );
		expect( postWithEditToken ).toHaveBeenCalledWith( {
			action: 'readinglists', command: 'create', name: 'My list', rejectduplicates: true, formatversion: 2
		} );
		expect( spy ).toHaveBeenCalledWith( 'all' );
	} );

	it( 'propagates duplicate-name errors', async () => {
		const postWithEditToken = vi.fn().mockRejectedValue( 'readinglists-db-error-duplicate-list' );
		api.stubApi( { postWithEditToken } );

		await expect( api.createList( 'My list' ) ).rejects.toBe( 'readinglists-db-error-duplicate-list' );
	} );
} );

describe( 'updateList', () => {
	it( 'calls postWithEditToken when updating a list', async () => {
		const spy = vi.spyOn( api, 'invalidateSessionCache' );
		const postWithEditToken = vi.fn();
		api.stubApi( { postWithEditToken } );
		await api.updateList( 1, 'My list', 'My list description' );
		expect( postWithEditToken ).toHaveBeenCalledWith( {
			action: 'readinglists',
			command: 'update',
			list: 1,
			name: 'My list',
			description: 'My list description',
			formatversion: 2
		} );
		expect( spy ).toHaveBeenCalledWith( 'all' );
	} );
} );

describe( 'deleteList', () => {
	it( 'calls postWithEditToken when deleting a list', async () => {
		const spy = vi.spyOn( api, 'invalidateSessionCache' );
		const postWithEditToken = vi.fn();
		api.stubApi( { postWithEditToken } );
		await api.deleteList( 1 );
		expect( postWithEditToken ).toHaveBeenCalled();
		expect( spy ).toHaveBeenCalledWith( 'all' );
	} );
} );
