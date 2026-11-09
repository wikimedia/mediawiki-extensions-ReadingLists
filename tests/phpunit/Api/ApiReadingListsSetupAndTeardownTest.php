<?php

namespace MediaWiki\Extension\ReadingLists\Tests\Api;

use MediaWiki\Extension\ReadingLists\Service\BookmarkEntryLookupService;
use MediaWiki\Tests\Api\ApiTestCase;
use MediaWiki\User\User;

/**
 * @covers \MediaWiki\Extension\ReadingLists\Api\ApiReadingListsSetup
 * @covers \MediaWiki\Extension\ReadingLists\Api\ApiReadingListsTeardown
 * @covers \MediaWiki\Extension\ReadingLists\Api\ApiReadingLists
 * @group medium
 * @group API
 * @group Database
 */
class ApiReadingListsSetupAndTeardownTest extends ApiTestCase {

	use ReadingListsApiTestHelperTrait;

	/** @var array */
	private $apiParams = [
		'action' => 'readinglists',
		'format' => 'json',
	];

	/** @var User */
	private $user;

	protected function setUp(): void {
		parent::setUp();

		$this->setMwGlobals( [
			'wgCentralIdLookupProvider' => 'local',
		] );

		$this->user = $this->getTestSysop()->getUser();
	}

	public function testSetup() {
		$this->addProjects( [ 'test' ] );

		$this->apiParams['command'] = 'setup';
		$result = $this->doApiRequestWithToken( $this->apiParams, null, $this->user );
		$this->assertEquals( 'Success', $result[0]['setup']['result'] );
		$this->readingListsTeardown( $this->user );
	}

	/**
	 * @depends testSetup
	 */
	public function testTeardown() {
		$bookmarkEntryLookupService = $this->createMock( BookmarkEntryLookupService::class );
		$bookmarkEntryLookupService->expects( $this->once() )
			->method( 'invalidateBookmarkBloomFilter' );
		$this->setService( 'ReadingLists.BookmarkEntryLookupService', $bookmarkEntryLookupService );

		$this->readingListsSetup( $this->user );
		$this->apiParams['command'] = 'teardown';
		$result = $this->doApiRequestWithToken( $this->apiParams, null, $this->user );
		$this->assertEquals( "Success", $result[0]['teardown']['result'] );
	}
}
