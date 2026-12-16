<template>
	<cdx-dialog
		:open="true"
		:title="dialogTitle"
		class="reading-lists-delete-collection-dialog"
		:render-in-place="true"
		:primary-action="primaryAction"
		:default-action="defaultAction"
		@primary="$emit( 'confirm' )"
		@default="$emit( 'close' )"
		@update:open="$emit( 'close' )"
	>
		<p>{{ dialogText }}</p>
	</cdx-dialog>
</template>

<script>
const { computed } = require( 'vue' );
const { storeToRefs } = require( 'pinia' );
const { useReadingListsStore } = require( '../store.js' );
const { CdxDialog } = require( '../../../codex.js' );

/**
 * Confirmation dialog for deleting a collection.
 */
// @vue/component
module.exports = exports = {
	name: 'DeleteCollectionDialog',
	components: {
		CdxDialog
	},
	props: {
		isDeleting: {
			type: Boolean,
			default: false
		}
	},
	emits: [ 'confirm', 'close' ],
	setup( props ) {
		const dialogText = mw.msg( 'readinglists-customlists-delete-collection-dialog-text' );

		const store = useReadingListsStore();
		const { title } = storeToRefs( store );

		const dialogTitle = computed( () => mw.msg(
			'readinglists-customlists-delete-collection-dialog-title',
			title.value
		) );

		const primaryAction = computed( () => ( {
			label: mw.msg( 'readinglists-customlists-delete-collection-dialog-confirm' ),
			actionType: 'destructive',
			disabled: props.isDeleting
		} ) );

		const defaultAction = computed( () => ( {
			label: mw.msg( 'readinglists-customlists-delete-collection-dialog-cancel' ),
			disabled: props.isDeleting
		} ) );

		return {
			dialogTitle,
			dialogText,
			primaryAction,
			defaultAction
		};
	}
};
</script>
