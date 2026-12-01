<template>
	<nav class="reading-lists-nav">
		<ul class="reading-lists-nav-links">
			<li>
				<router-link
					class="reading-lists-special-nav-link"
					:to="allItemsTo">
					{{ allItemsText }}
				</router-link>
			</li>
			<li>
				<router-link
					class="reading-lists-special-nav-link"
					:to="collectionsUrl">
					{{ collectionsText }}
				</router-link>
			</li>
		</ul>

		<div
			v-if="isCustomList"
			class="reading-lists-nav-settings">
			<cdx-menu-button
				:selected="null"
				:menu-items="collectionSettings"
				weight="quiet"
				class="reading-lists-nav-settings-button"
				:aria-label="collectionSettingsLabel"
				@update:selected="onSelectSetting">
				<cdx-icon :icon="cdxIconSettings" size="medium"></cdx-icon>
			</cdx-menu-button>
		</div>

		<cdx-button
			v-if="isCollections && !isListView"
			class="reading-lists-nav-create-button"
			action="progressive"
			weight="quiet"
			@click="onCreateCollection"
		>
			<cdx-icon :icon="cdxIconAdd"></cdx-icon>
			{{ createButtonLabel }}
		</cdx-button>
	</nav>
</template>

<script>
const { computed } = require( 'vue' );
const { storeToRefs } = require( 'pinia' );
const { useReadingListsStore } = require( '../store.js' );
const { RouterLink } = require( 'vue-router' );
const { actions } = require( 'ext.readingLists.common' );
const { CdxButton, CdxIcon, CdxMenuButton } = require( '../../../codex.js' );
const { cdxIconAdd, cdxIconSettings } = require( '../../../icons.json' );
const {
	actionSettingsDeleteClick,
	actionSettingsRenameClick,
	actionCreateCollectionButtonClick
} = actions;

// string to be appended to URL on the mobile collections view - same for all languages
const collectionsPath = '/collections';
const collectionSettingsLabel = mw.msg( 'readinglists-customlists-collection-settings' );
const renameCollectionLabel = mw.msg( 'readinglists-customlists-rename-collection' );
const deleteCollectionLabel = mw.msg( 'readinglists-customlists-delete-collection' );

// @vue/component
module.exports = exports = {
	components: {
		CdxButton,
		CdxIcon,
		CdxMenuButton,
		RouterLink
	},
	props: {
		isCustomList: {
			type: Boolean,
			required: true
		},
		/**
		 * Whether the page shows a list view (as opposed to a grid view).
		 */
		isListView: {
			type: Boolean,
			default: false
		}
	},
	emits: [
		'create-collection',
		'rename-collection',
		'delete-collection'
	],
	setup: ( props, { emit } ) => {
		const store = useReadingListsStore();
		const { isCollections } = storeToRefs( store );

		// Router target (relative to the special page base) for the all-items view.
		const allItemsTo = '/';
		const allItemsText = mw.msg( 'readinglists-customlists-allitems' );
		const collectionsUrl = collectionsPath;
		const collectionsText = mw.msg( 'readinglists-customlists-collections' );
		const collectionSettings = [
			{
				label: renameCollectionLabel,
				value: 'rename'
			},
			{
				label: deleteCollectionLabel,
				value: 'delete',
				action: 'destructive'
			}
		];

		const createButtonLabel = computed( () => mw.msg( 'readinglists-customlists-create-collection-short' ) );

		const onCreateCollection = () => {
			emit( 'create-collection' );
			actionCreateCollectionButtonClick();
		};

		const onSelectSetting = ( selected ) => {
			if ( selected === 'rename' ) {
				emit( 'rename-collection' );
				actionSettingsRenameClick();
			} else if ( selected === 'delete' ) {
				emit( 'delete-collection' );
				actionSettingsDeleteClick();
			}
		};

		return {
			isCollections,
			cdxIconAdd,
			allItemsTo,
			allItemsText,
			collectionsUrl,
			collectionsText,
			onCreateCollection,
			cdxIconSettings,
			collectionSettingsLabel,
			collectionSettings,
			onSelectSetting,
			createButtonLabel
		};
	}
};
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.reading-lists-nav {
	margin-bottom: @spacing-100;
	display: flex;
	align-items: center;
	justify-content: space-between;

	&-links {
		margin: 0;
		display: flex;
		gap: @spacing-125;
		align-items: center;
		// Needed to override content styles in Minerva
		/* stylelint-disable-next-line declaration-no-important */
		list-style: none !important;

		li {
			margin: 0;
		}
	}

	a.reading-lists-special-nav-link {
		font-weight: bold;

		// needed to explicitly specify no visited styles - I welcome a better way to do this
		&:visited,
		&:visited:hover {
			color: @color-progressive;
		}

		&.router-link-active {
			color: @color-base;

			&:visited,
			&:visited:hover {
				color: @color-base;
			}
		}
	}

	ul {
		padding-left: 0;
		padding-inline: 0;
	}
}

.reading-lists-collection-settings-popover.cdx-popover {
	padding: 0 0 @spacing-75 0;
	width: @size-1200;
}

.reading-lists-nav-settings-button.cdx-button {
	@media ( any-pointer: coarse ) {
		min-width: @min-size-interactive-touch;
		min-height: @min-size-interactive-touch;
	}
}

.reading-lists-collection-settings-actions .cdx-button {
	width: 100%;
	justify-content: flex-start;
	padding: @spacing-50 @spacing-75;
	font-weight: @font-weight-normal;
}

</style>
