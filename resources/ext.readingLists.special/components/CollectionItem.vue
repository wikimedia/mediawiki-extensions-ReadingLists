<template>
	<li class="reading-lists-item" :class="rootClasses">
		<cdx-card
			class="reading-lists-item__card"
			:url="collectionData.url"
			:thumbnail="collectionData.thumbnail ? { url: collectionData.thumbnail } : undefined"
			thumbnail-size="large"
			:thumbnail-position="isMobileResolution ? 'inline-start' : 'block-start'"
			:force-thumbnail="isMobileResolution"
			:separation="isMobileResolution ? 'divider' : 'outline'"
		>
			<template #title>
				{{ collectionData.title }}
			</template>
			<template v-if="collectionData.redirectTitle" #supporting-text>
				<cdx-icon :icon="cdxIconInfo"></cdx-icon>
				<span v-i18n-html:readinglists-redirect-to="[ collectionData.redirectTitle ]">
				</span>
			</template>
			<template
				v-if="!collectionData.redirectTitle && collectionData.description"
				#description
			>
				{{ collectionData.description }}
			</template>
		</cdx-card>
	</li>
</template>

<script>
const { computed } = require( 'vue' );
const { storeToRefs } = require( 'pinia' );
const { useReadingListsStore } = require( '../store.js' );
const { cdxIconInfo } = require( '../../../icons.json' );
const { CdxCard, CdxIcon } = require( '../../../codex.js' );

/**
 * An item in a collection (reading list). Displayed as a Codex Card.
 */
// @vue/component
module.exports = exports = {
	name: 'CollectionItem',
	components: { CdxCard, CdxIcon },
	props: {
		collectionData: {
			type: Object,
			// FIXME: This prop should be required instead of having a default.
			default: () => ( {
				id: 1,
				title: 'Example',
				description: 'Lorem ipsum dolor sit amet'
			} )
		}
	},
	setup( props ) {
		const store = useReadingListsStore();
		const { isMobileResolution } = storeToRefs( store );

		const rootClasses = computed( () => ( {
			'reading-lists-item--has-thumbnail': !!props.collectionData.thumbnail
		} ) );

		return {
			isMobileResolution,
			rootClasses,
			cdxIconInfo
		};
	}
};
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.reading-lists-item {
	// This element is a grid item. We need to make the internal card full-height.
	display: flex;

	// Minerva sets a bottom margin on every content li element except the last.
	.content li&,
	& {
		margin: 0;
	}

	.reading-lists-item__card {
		// Make the card full-width too.
		width: @size-full;

		&.cdx-card--title-only {
			// Override CdxCard styles to make cards with no description align title text to top.
			// This only applies for the block-start thumbnail position (on small screens).
			align-items: flex-start;
		}
	}

	/** Increase specificity so loading @wikimedia/codex doesnt override aspect-ratio (T439897) */
	.cdx-card .cdx-card__thumbnail.cdx-thumbnail {
		.cdx-thumbnail__image {
			aspect-ratio: 1;
			// Center vertically and top align thumbnail image.
			background-position: center 0;
		}
	}

	// When there's a thumbnail, clamp title and description to 2 lines.
	&--has-thumbnail {
		.cdx-card__text__title,
		.cdx-card__text__description {
			// Contradictory to its name, non standards conforming `-webkit-box` value is supported
			// across all major browsers.
			// Must be used in combination with `-webkit-box-orient` to make `-webkit-line-clamp`
			// below work.
			display: -webkit-box;
			-webkit-box-orient: vertical;
			// Contain text to a given amount of lines when used in combination with
			// `display: -webkit-box` and ` `-webkit-box-orient`. It will end with ellipsis when
			// `text-overflow: ellipsis` is included.
			-webkit-line-clamp: 2;
			text-overflow: ellipsis;
			overflow: hidden;
		}
	}

	// Simulate divider separation styles from Codex. We have to copy this style because the one in
	// Codex expects `.cdx-card` elements to be direct siblings, while we wrap ours in `<li>`s.
	& + & > .cdx-card--separation-divider {
		border-top: @border-base;
	}
}
</style>
