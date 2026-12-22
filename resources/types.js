/**
 * @typedef {Object} Collection
 * @property {number} id
 * @property {number} size
 * @property {string} name
 * @property {boolean} [default]
 */

/**
 * @typedef {Collection & { withTitle: boolean }} CollectionWithTitle
 */

/**
 * @typedef {Object} CollectionItemLocal
 * @property {number} id
 * @property {string} title
 * @property {number} [pageid]
 */

/**
 * @typedef {CollectionItemLocal & { project: string }} CollectionItem
 */

/**
 * @typedef {Object} CollectionCardThumbnail
 */

/**
 * @typedef {Object} CollectionCard
 * @property {number} id
 * @property {string} title
 * @property {string} [redirectTitle]
 * @property {string|null} [description]
 * @property {string} [project]
 * @property {boolean} [missing]
 * @property {CollectionCardThumbnail|null} thumbnail
 */

/**
 * @typedef {Object} RenderedCollection
 * @property {number} id
 * @property {string} title
 * @property {string} description
 * @property {string} url
 */

/**
 * @typedef {Object} ImportedList
 * @property {number} id
 * @property {string} title
 * @property {string} description
 * @property {string} project
 * @property {string} url
 * @property {boolean} missing
 * @property {string} [redirectTitle]
 * @property {string} [thumbnail]
 */

/**
 * @typedef {Object} ImportedLists
 * @property {string} name
 * @property {string} description
 * @property {string} [error]
 * @property {ImportedList[]} list
 */

/**
 * @typedef {Object} BookmarkPopoverResult
 * @property {boolean} isSaved Whether the page remains saved in any reading list
 * @property {boolean} showNotification Whether to show an mw.notification. Only needed if
 *                                      a page is saved to a custom list or unsaved.
 * @property {boolean} [isError] Did an error occur?
 * @property {boolean} [isRemoved] Whether the action removed the page from a list.
 *                               Defaults to !isSaved for removal from all lists.
 * @property {number|null} [listId] ID of the collection the page was added to or removed from, if any.
 * @property {string|null} [listName] Name of that collection, if any.
 */

module.exports = {};
