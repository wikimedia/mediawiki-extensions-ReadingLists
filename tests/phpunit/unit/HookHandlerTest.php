<?php

namespace MediaWiki\Extension\ReadingLists\Tests;

use MediaWiki\Config\Config;
use MediaWiki\Config\HashConfig;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\ReadingLists\HookHandler;
use MediaWiki\Extension\ReadingLists\Service\BookmarkEntryLookupService;
use MediaWiki\Message\Message;
use MediaWiki\Output\OutputPage;
use MediaWiki\Skin\SkinTemplate;
use MediaWiki\SpecialPage\SpecialPageFactory;
use MediaWiki\Title\Title;
use MediaWiki\Title\TitleFactory;
use MediaWiki\User\CentralId\CentralIdLookup;
use MediaWiki\User\CentralId\CentralIdLookupFactory;
use MediaWiki\User\UserIdentity;
use MediaWiki\User\UserIdentityUtils;

/**
 * @covers \MediaWiki\Extension\ReadingLists\HookHandler
 */
class HookHandlerTest extends \MediaWikiUnitTestCase {

	protected function tearDown(): void {
		RequestContext::resetMain();
		parent::tearDown();
	}

	private function createHookHandler(
		?Config $config = null,
		?UserIdentityUtils $userIdentityUtils = null
	): HookHandler {
		$title = $this->createMock( Title::class );
		$title->method( 'getLinkURL' )
			->willReturn( '/wiki/Special:ReadingLists' );

		$titleFactory = $this->createMock( TitleFactory::class );
		$titleFactory->method( 'makeTitle' )->willReturn( $title );

		$specialPageFactory = $this->createMock( SpecialPageFactory::class );
		$specialPageFactory->method( 'getLocalNameFor' )
			->willReturnCallback( static fn ( $name, $subpage = false ) =>
				$subpage === false ? $name : "$name/$subpage" );

		$centralIdLookup = $this->createMock( CentralIdLookup::class );
		$centralIdLookup->method( 'centralIdFromLocalUser' )->willReturn( 0 );
		$centralIdLookupFactory = $this->createMock( CentralIdLookupFactory::class );
		$centralIdLookupFactory->method( 'getLookup' )->willReturn( $centralIdLookup );

		return new HookHandler(
			$config ?? $this->createMock( Config::class ),
			$this->createMock( BookmarkEntryLookupService::class ),
			$this->createMock( CentralIdLookupFactory::class ),
			$userIdentityUtils ?? $this->createMock( UserIdentityUtils::class ),
			$specialPageFactory,
			$titleFactory
		);
	}

	private function createSkinTemplate(
		string $skinName,
		UserIdentity $user,
		?OutputPage $output = null
	): SkinTemplate {
		$message = $this->createMock( Message::class );
		$message->method( 'text' )->willReturn( 'Save' );

		$skin = $this->createMock( SkinTemplate::class );
		$skin->method( 'getSkinName' )->willReturn( $skinName );
		$skin->method( 'getUser' )->willReturn( $user );
		$skin->method( 'msg' )->willReturn( $message );
		if ( $output !== null ) {
			$skin->method( 'getOutput' )->willReturn( $output );
		}
		return $skin;
	}

	private function getLinks(): array {
		return [
			'user-menu' => [],
			'views' => [],
			'actions' => [],
		];
	}

	/**
	 * @dataProvider provideIsSkinSupported
	 */
	public function testIsSkinSupported( string $skinName, bool $expected ) {
		$this->assertSame( $expected, HookHandler::isSkinSupported( $skinName ) );
	}

	public static function provideIsSkinSupported(): array {
		return [
			'vector-2022 is supported' => [ 'vector-2022', true ],
			'minerva is supported' => [ 'minerva', true ],
			'cologneblue is not supported' => [ 'cologneblue', false ],
			'modern is not supported' => [ 'modern', false ],
			'monobook is not supported' => [ 'monobook', false ],
			'timeless is not supported' => [ 'timeless', false ],
			'vector (legacy) is not supported' => [ 'vector', false ],
			'empty string is not supported' => [ '', false ],
		];
	}

	public function testBookmarkIconButtonAddedForMainNamespacePageWithCTA(): void {
		$config = new HashConfig( [
			'ReadingListsEnabled' => false,
			'ReadingListBetaFeature' => false,
			'ReadingListsMinervaCTA' => true,
		] );
		$user = $this->createMock( UserIdentity::class );
		$user->method( 'isRegistered' )->willReturn( false );
		$userIdentityUtils = $this->createMock( UserIdentityUtils::class );
		$userIdentityUtils->method( 'isTemp' )->willReturn( false );

		$title = $this->createMock( Title::class );
		$title->method( 'getNamespace' )->willReturn( NS_MAIN );
		$title->method( 'isContentPage' )->willReturn( true );
		$output = $this->createMock( OutputPage::class );
		$output->method( 'isArticle' )->willReturn( true );
		$output->method( 'getTitle' )->willReturn( $title );
		$output->expects( $this->once() )
			->method( 'addModules' )
			->with( 'ext.readingLists.bookmark.anonymous' );

		$skin = $this->createSkinTemplate( 'minerva', $user, $output );
		$links = $this->getLinks();
		$this->createHookHandler( $config, $userIdentityUtils )
			->onSkinTemplateNavigation__Universal( $skin, $links );

		$this->assertArrayNotHasKey( 'readinglists', $links['user-menu'] );
		$this->assertArrayHasKey( 'bookmark', $links['views'] );
	}

	public function testBookmarkIconButtonNotAddedForMainNamespacePageWithCTAInVector(): void {
		$config = new HashConfig( [
			'ReadingListsEnabled' => false,
			'ReadingListBetaFeature' => false,
			'ReadingListsMinervaCTA' => true,
			'ReadingListsVector2022CTA' => false,
		] );
		$user = $this->createMock( UserIdentity::class );
		$user->method( 'isRegistered' )->willReturn( false );
		$userIdentityUtils = $this->createMock( UserIdentityUtils::class );
		$userIdentityUtils->method( 'isTemp' )->willReturn( false );

		$skin = $this->createSkinTemplate( 'vector-2022', $user );
		$links = $this->getLinks();
		$this->createHookHandler( $config, $userIdentityUtils )
			->onSkinTemplateNavigation__Universal( $skin, $links );

		$this->assertArrayNotHasKey( 'readinglists', $links['user-menu'] );
		$this->assertArrayNotHasKey( 'bookmark', $links['views'] );
	}

	public function testBookmarkIconButtonAddedForMainNamespacePageWithVectorCTA(): void {
		$config = new HashConfig( [
			'ReadingListsEnabled' => false,
			'ReadingListBetaFeature' => false,
			'ReadingListsVector2022CTA' => true,
		] );
		$user = $this->createMock( UserIdentity::class );
		$user->method( 'isRegistered' )->willReturn( false );
		$userIdentityUtils = $this->createMock( UserIdentityUtils::class );
		$userIdentityUtils->method( 'isTemp' )->willReturn( false );

		$title = $this->createMock( Title::class );
		$title->method( 'getNamespace' )->willReturn( NS_MAIN );
		$title->method( 'isContentPage' )->willReturn( true );
		$output = $this->createMock( OutputPage::class );
		$output->method( 'isArticle' )->willReturn( true );
		$output->method( 'getTitle' )->willReturn( $title );
		$output->expects( $this->once() )
			->method( 'addModules' )
			->with( 'ext.readingLists.bookmark.anonymous' );

		$skin = $this->createSkinTemplate( 'vector-2022', $user, $output );
		$links = $this->getLinks();
		$this->createHookHandler( $config, $userIdentityUtils )
			->onSkinTemplateNavigation__Universal( $skin, $links );

		$this->assertArrayNotHasKey( 'readinglists', $links['user-menu'] );
		$this->assertArrayHasKey( 'bookmark', $links['views'] );
	}

	public function testBookmarkNotAddedForUnsupportedSkin(): void {
		$skin = $this->createMock( SkinTemplate::class );
		$skin->method( 'getSkinName' )->willReturn( 'monobook' );
		$skin->expects( $this->never() )->method( 'getUser' );

		$links = $this->getLinks();
		$this->createHookHandler()->onSkinTemplateNavigation__Universal( $skin, $links );

		$this->assertArrayNotHasKey( 'readinglists', $links['user-menu'] );
		$this->assertArrayNotHasKey( 'bookmark', $links['views'] );
	}

	public static function provideBookmarkForNamespace(): array {
		return [
			'content page shows bookmark' => [
				'vector-2022',
				true,
				true
			],
			'non-content page hides bookmark' => [
				'vector-2022',
				false,
				false
			]
		];
	}

	/**
	 * @dataProvider provideBookmarkForNamespace
	 */
	public function testBookmarkForNamespace(
		string $skin,
		bool $isContentPage,
		bool $expectedBookmark
	): void {
		$config = new HashConfig( [
			'ReadingListsEnabled' => true,
			'ReadingListBetaFeature' => false,
			'ReadingListsMinervaCTA' => true,
		] );
		$user = $this->createMock( UserIdentity::class );
		$user->method( 'isRegistered' )->willReturn( true );
		$userIdentityUtils = $this->createMock( UserIdentityUtils::class );

		$title = $this->createMock( Title::class );
		$title->method( 'isContentPage' )->willReturn( $isContentPage );
		$output = $this->createMock( OutputPage::class );
		$output->method( 'isArticle' )->willReturn( true );
		$output->method( 'getTitle' )->willReturn( $title );

		$skin = $this->createSkinTemplate( $skin, $user, $output );
		$links = $this->getLinks();
		$this->createHookHandler( $config, $userIdentityUtils )
			->onSkinTemplateNavigation__Universal( $skin, $links );

		// The user-menu link is not gated by namespace; only the page-specific
		// bookmark action is. @see testBookmarkIconButtonNotAddedForTalkPageWithBetaFeatureEnabled
		$this->assertArrayHasKey( 'readinglists', $links['user-menu'] );
		if ( $expectedBookmark ) {
			$this->assertArrayHasKey( 'bookmark', $links['views'] );
		} else {
			$this->assertArrayNotHasKey( 'bookmark', $links['views'] );
		}
	}
}
