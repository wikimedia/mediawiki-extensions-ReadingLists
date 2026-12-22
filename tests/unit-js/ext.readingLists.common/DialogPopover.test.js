import { mount } from '@vue/test-utils';
import { CdxDialog, CdxPopover } from '@wikimedia/codex';
import DialogPopover from '../../../resources/ext.readingLists.common/DialogPopover.vue';

function setViewportWidth( width ) {
	Object.defineProperty( window, 'innerWidth', {
		configurable: true,
		writable: true,
		value: width
	} );
}

const requiredProps = {
	open: true,
	title: 'Title',
	primaryAction: { label: 'Save', actionType: 'progressive' }
};

describe.each( [
	{ layout: 'desktop', width: 1024, codexComponent: CdxDialog },
	{ layout: 'mobile', width: 400, codexComponent: CdxPopover }
] )( 'DialogPopover: $layout', ( { width, codexComponent } ) => {
	let wrapper;
	let warnSpy;

	function mountDialogPopover( props ) {
		wrapper = mount( DialogPopover, {
			props,
			global: { stubs: { teleport: true } }
		} );
		return wrapper.getComponent( codexComponent );
	}

	beforeEach( () => {
		setViewportWidth( width );
		warnSpy = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		wrapper.unmount();
		warnSpy.mockRestore();
	} );

	it( 'renders without defaultAction and without a Vue warning', () => {
		const codexWrapper = mountDialogPopover( requiredProps );

		expect( codexWrapper.props( 'defaultAction' ) ).toBe( null );
		expect( warnSpy ).not.toHaveBeenCalled();
	} );

	it.each( [ true, false ] )( 'passes useCloseButton %s to the Codex component', ( useCloseButton ) => {
		const codexWrapper = mountDialogPopover( { ...requiredProps, useCloseButton } );

		// A declared prop does not fall through to the root as an attribute.
		expect( wrapper.props( 'useCloseButton' ) ).toBe( useCloseButton );
		expect( codexWrapper.props( 'useCloseButton' ) ).toBe( useCloseButton );
	} );

	it( 'hides the close button by default', () => {
		const codexWrapper = mountDialogPopover( requiredProps );

		expect( codexWrapper.props( 'useCloseButton' ) ).toBe( false );
	} );
} );
