<?php

namespace MediaWiki\Extension\ReadingLists\Tests\Unit\Service;

use MediaWiki\Extension\ReadingLists\ReadingListRepository;
use MediaWiki\Extension\ReadingLists\ReadingListRepositoryException;
use MediaWiki\Extension\ReadingLists\ReadingListRepositoryFactory;
use MediaWiki\Extension\ReadingLists\Service\BookmarkBloomFilterCache;
use MediaWikiUnitTestCase;
use PHPUnit\Framework\MockObject\MockObject;
use Psr\Log\NullLogger;
use Wikimedia\LightweightObjectStore\ExpirationAwareness;
use Wikimedia\ObjectCache\HashBagOStuff;
use Wikimedia\ObjectCache\MultiWriteBagOStuff;
use Wikimedia\ObjectCache\WANObjectCache;
use Wikimedia\Rdbms\DBError;
use Wikimedia\Rdbms\IDBAccessObject;
use Wikimedia\Stats\StatsFactory;
use Wikimedia\Stats\UnitTestingHelper;

/**
 * @covers \MediaWiki\Extension\ReadingLists\Service\BookmarkBloomFilterCache
 */
class BookmarkBloomFilterCacheTest extends MediaWikiUnitTestCase {

	private const CENTRAL_ID = 42;
	private const MAX_ITEMS = 5;

	private WANObjectCache $cache;
	private UnitTestingHelper $statsHelper;
	private float $mockTime;

	protected function setUp(): void {
		parent::setUp();
		$this->mockTime = 1000000000.0;
		$this->cache = new WANObjectCache( [ 'cache' => new HashBagOStuff() ] );
		$this->cache->setMockTime( $this->mockTime );
		$this->statsHelper = StatsFactory::newUnitTestingHelper();
	}

	private function createBloomFilterCache(
		ReadingListRepository $repository,
		?WANObjectCache $cache = null,
		int $maxItems = self::MAX_ITEMS
	): BookmarkBloomFilterCache {
		/** @var ReadingListRepositoryFactory&MockObject $factory */
		$factory = $this->createMock( ReadingListRepositoryFactory::class );
		$factory->method( 'create' )->willReturn( $repository );

		return new BookmarkBloomFilterCache(
			$factory,
			$cache ?? $this->cache,
			new NullLogger(),
			$this->statsHelper->getStatsFactory(),
			$maxItems
		);
	}

	/**
	 * @return ReadingListRepository&MockObject
	 */
	private function createMockRepository( array $savedTitles = [] ): ReadingListRepository&MockObject {
		$repository = $this->createMock( ReadingListRepository::class );
		$repository->method( 'getSavedPageTitlesForProject' )
			->willReturn( $savedTitles );
		return $repository;
	}

	public function testGetBloomFilterStatus_returnsFalseWhenCacheMissing() {
		$cache = $this->createBloomFilterCache( $this->createMockRepository() );

		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );
		$this->assertSame( 1, $this->statsHelper->count(
			'bloom_cache_miss_total{reason="absent"}'
		) );
	}

	public function testRebuildBloomFilter_usesPrimaryReadForCacheRebuild() {
		$repository = $this->createMock( ReadingListRepository::class );
		$repository->expects( $this->once() )->method( 'getSavedPageTitlesForProject' )
			->with( '@local', self::MAX_ITEMS + 1, IDBAccessObject::READ_LATEST )
			->willReturn( [ 'Cat' ] );

		$cache = $this->createBloomFilterCache( $repository );
		$cache->rebuildBloomFilter( self::CENTRAL_ID );
	}

	public function testRebuildBloomFilter_usesCorrectTTL() {
		$service = $this->createBloomFilterCache( $this->createMockRepository( [ 'Cat' ] ), $this->cache );
		$service->rebuildBloomFilter( self::CENTRAL_ID );

		$curTTL = null;
		$this->cache->get(
			$this->cache->makeKey( 'readinglists', 'bloom', self::CENTRAL_ID ),
			$curTTL
		);

		$this->assertSame( (float)ExpirationAwareness::TTL_MONTH, $curTTL );
	}

	public function testGetBloomFilterStatus_returnsFatalForInvalidProjectConfig() {
		$repository = $this->createMockRepository();
		$repository->expects( $this->once() )->method( 'getSavedPageTitlesForProject' )
			->willThrowException( $this->createMock( ReadingListRepositoryException::class ) );

		$cache = $this->createBloomFilterCache( $repository );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->rebuildBloomFilter( self::CENTRAL_ID );

		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertFalse( $status->isOK() );
	}

	public function testGetBloomFilterStatus_returnsTooLargeStateWhenUserExceedsMaxItems() {
		$titles = array_map(
			static fn ( int $i ) => "Page_$i",
			range( 1, self::MAX_ITEMS + 1 )
		);

		$cache = $this->createBloomFilterCache( $this->createMockRepository( $titles ) );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->rebuildBloomFilter( self::CENTRAL_ID );

		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertTrue( $status->isOK() );
		$this->assertSame( BookmarkBloomFilterCache::BUILD_TOO_LARGE, $status->getValue() );
		$this->assertStringNotContainsString(
			'bloom_cache_hit_value_age_seconds',
			implode( "\n", $this->statsHelper->getAllFormatted() )
		);
	}

	/**
	 * A user with no reading lists gets the EMPTY state cached instead of a
	 * real bloom filter, with the normal long TTL. The short failure TTL is
	 * only for error states.
	 */
	public function testStoreEmptyBloomFilter_returnsEmptyStateWithNormalTtl(): void {
		$cache = $this->createBloomFilterCache( $this->createMockRepository() );

		// A cache miss creates the check key. Advance the clock so the stored
		// value is newer than the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );
		$this->mockTime++;
		$cache->storeEmptyBloomFilter( self::CENTRAL_ID );

		$currentTtl = null;
		$this->cache->get(
			$this->cache->makeKey( 'readinglists', 'bloom', self::CENTRAL_ID ),
			$currentTtl
		);
		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertTrue( $status->isOK() );
		$this->assertSame( BookmarkBloomFilterCache::BUILD_EMPTY, $status->getValue() );
		$this->assertSame( (float)ExpirationAwareness::TTL_MONTH, $currentTtl );
	}

	public function testRebuildBloomFilter_storesEmptyStateWhenUserHasNoSavedPages(): void {
		$cache = $this->createBloomFilterCache( $this->createMockRepository() );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the storedvalue is newer than the check key.
		$this->mockTime++;
		$cache->rebuildBloomFilter( self::CENTRAL_ID );
		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertTrue( $status->isOK() );
		$this->assertSame( BookmarkBloomFilterCache::BUILD_EMPTY, $status->getValue() );
	}

	public function testGetBloomFilterStatus_returnsDbErrorStateWhenRebuildFails() {
		$repository = $this->createMock( ReadingListRepository::class );
		$repository->expects( $this->once() )->method( 'getSavedPageTitlesForProject' )
			->willThrowException( new DBError( null, 'temporary failure' ) );

		$cache = $this->createBloomFilterCache( $repository );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->rebuildBloomFilter( self::CENTRAL_ID );

		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertTrue( $status->isOK() );
		$this->assertSame( BookmarkBloomFilterCache::BUILD_DB_ERROR, $status->getValue() );
	}

	/**
	 * @dataProvider provideRebuildOutcomes
	 */
	public function testRebuildBloomFilter_recordsOutcomeMetric(
		string $buildResult,
		string $expectedMetricResult
	) {
		$repository = $this->createMock( ReadingListRepository::class );

		switch ( $buildResult ) {
			case BookmarkBloomFilterCache::BUILD_SUCCESS:
				$repository->method( 'getSavedPageTitlesForProject' )
					->willReturn( [ 'Cat' ] );
				break;
			case BookmarkBloomFilterCache::BUILD_EMPTY:
				$repository->method( 'getSavedPageTitlesForProject' )
					->willReturn( [] );
				break;
			case BookmarkBloomFilterCache::BUILD_TOO_LARGE:
				$repository->method( 'getSavedPageTitlesForProject' )->willReturn(
					array_map(
						static fn ( int $i ) => "Page_$i",
						range( 1, self::MAX_ITEMS + 1 )
					)
				);
				break;
			case BookmarkBloomFilterCache::BUILD_DB_ERROR:
				$repository->method( 'getSavedPageTitlesForProject' )
					->willThrowException( new DBError( null, 'temporary failure' ) );
				break;
			case BookmarkBloomFilterCache::BUILD_CONFIG_ERROR:
				$repository->method( 'getSavedPageTitlesForProject' )
					->willThrowException( $this->createMock( ReadingListRepositoryException::class ) );
				break;
		}

		$cache = $this->createBloomFilterCache( $repository );
		$cache->rebuildBloomFilter( self::CENTRAL_ID );

		$this->assertSame( 1, $this->statsHelper->count(
			"bloom_rebuild_total{result=\"$expectedMetricResult\"}"
		) );
	}

	public static function provideRebuildOutcomes(): array {
		return [
			'successful build' => [ BookmarkBloomFilterCache::BUILD_SUCCESS, 'success' ],
			'user with no saved pages' => [ BookmarkBloomFilterCache::BUILD_EMPTY, 'empty' ],
			'user over the item limit' => [ BookmarkBloomFilterCache::BUILD_TOO_LARGE, 'too_large' ],
			'database error' => [ BookmarkBloomFilterCache::BUILD_DB_ERROR, 'db_error' ],
			'invalid project configuration' => [ BookmarkBloomFilterCache::BUILD_CONFIG_ERROR, 'config_error' ],
		];
	}

	public function testGetBloomFilterStatus_returnsUnusableStateWhenCachedPayloadHasNoState() {
		$cache = $this->createBloomFilterCache( $this->createMockRepository() );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$this->cache->set(
			$this->cache->makeKey( 'readinglists', 'bloom', self::CENTRAL_ID ),
			[
				'filter' => [],
			],
			3600,
			[ 'version' => BookmarkBloomFilterCache::CACHE_VERSION ]
		);

		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertTrue( $status->isOK() );
		$this->assertSame( BookmarkBloomFilterCache::BUILD_UNUSABLE, $status->getValue() );
	}

	public function testInvalidateBloomFilter_marksCachedFilterStale() {
		$cache = $this->createBloomFilterCache( $this->createMockRepository( [ 'Cat' ] ) );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->rebuildBloomFilter( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		$cache->invalidateBloomFilter( self::CENTRAL_ID );

		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );
		$this->assertSame( 1, $this->statsHelper->count(
			'bloom_cache_miss_total{reason="stale"}'
		) );
	}

	public function testInvalidateBloomFilter_marksCachedFilterStaleOnOtherWiki(): void {
		$sharedBag = new HashBagOStuff();
		$wikiABag = new MultiWriteBagOStuff( [ 'keyspace' => 'wikia', 'caches' => [ $sharedBag ] ] );
		$wikiBBag = new MultiWriteBagOStuff( [ 'keyspace' => 'wikib', 'caches' => [ $sharedBag ] ] );
		$wikiACache = new WANObjectCache( [ 'cache' => $wikiABag ] );
		$wikiBCache = new WANObjectCache( [ 'cache' => $wikiBBag ] );
		$wikiACache->setMockTime( $this->mockTime );
		$wikiBCache->setMockTime( $this->mockTime );

		$repository = $this->createMockRepository( [ 'Cat' ] );
		$wikiAFilterCache = $this->createBloomFilterCache( $repository, $wikiACache );
		$wikiBFilterCache = $this->createBloomFilterCache( $repository, $wikiBCache );

		// A cache miss creates the check key.
		$this->assertFalse( $wikiAFilterCache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$wikiAFilterCache->rebuildBloomFilter( self::CENTRAL_ID );
		$this->assertInstanceOf(
			\StatusValue::class,
			$wikiAFilterCache->getCachedBloomFilterStatus( self::CENTRAL_ID )
		);

		$wikiBFilterCache->invalidateBloomFilter( self::CENTRAL_ID );

		$this->assertFalse( $wikiAFilterCache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );
	}

	public function testInvalidateBloomFilter_marksCachedEmptyStateStale(): void {
		$cache = $this->createBloomFilterCache( $this->createMockRepository() );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->storeEmptyBloomFilter( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		$cache->invalidateBloomFilter( self::CENTRAL_ID );

		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );
	}

	public function testGetCachedBloomFilterStatus_returnsFalseForVersionMismatch() {
		$cache = $this->createBloomFilterCache( $this->createMockRepository( [ 'Cat' ] ) );
		$cache->rebuildBloomFilter( self::CENTRAL_ID );

		$this->cache->set(
			$this->cache->makeKey( 'readinglists', 'bloom', self::CENTRAL_ID ),
			[
				'state' => BookmarkBloomFilterCache::BUILD_SUCCESS,
				'filter' => [],
			],
			3600,
			[ 'version' => BookmarkBloomFilterCache::CACHE_VERSION + 1 ]
		);

		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );
		$this->assertSame( 1, $this->statsHelper->count(
			'bloom_cache_miss_total{reason="version_mismatch"}'
		) );
	}

	public function testGetCachedBloomFilterStatus_recordsUsableCacheValueAge() {
		$cache = $this->createBloomFilterCache( $this->createMockRepository( [ 'Cat' ] ) );
		// Match the production flow: a cache miss happens before the cache is rebuilt.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->rebuildBloomFilter( self::CENTRAL_ID );
		$this->mockTime += 7200;

		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertSame( 1.0, $this->statsHelper->sum(
			'bloom_cache_hit_value_age_seconds_count'
		) );
		$this->assertEqualsWithDelta( 7200.0, $this->statsHelper->sum(
			'bloom_cache_hit_value_age_seconds_sum'
		), 0.001 );
		$this->assertSame( 0.0, $this->statsHelper->sum(
			'bloom_cache_hit_value_age_seconds_bucket{le="3600"}'
		) );
		$this->assertSame( 1.0, $this->statsHelper->sum(
			'bloom_cache_hit_value_age_seconds_bucket{le="21600"}'
		) );
		$this->assertSame( 1.0, $this->statsHelper->sum(
			'bloom_cache_hit_value_age_seconds_bucket{le="2592000"}'
		) );
	}

	public function testGetCachedBloomFilterStatus_recordsEmptyCacheValueAge(): void {
		$cache = $this->createBloomFilterCache( $this->createMockRepository() );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->storeEmptyBloomFilter( self::CENTRAL_ID );
		$this->mockTime += 7200;

		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertSame( BookmarkBloomFilterCache::BUILD_EMPTY, $status->getValue() );
		$this->assertSame( 1.0, $this->statsHelper->sum(
			'bloom_cache_hit_value_age_seconds_count'
		) );
		$this->assertEqualsWithDelta( 7200.0, $this->statsHelper->sum(
			'bloom_cache_hit_value_age_seconds_sum'
		), 0.001 );
	}

	public function testRebuildBloomFilter_normalizesTitleSpacesToUnderscores() {
		$cache = $this->createBloomFilterCache( $this->createMockRepository( [ 'Main Page' ] ) );

		// A cache miss creates the check key.
		$this->assertFalse( $cache->getCachedBloomFilterStatus( self::CENTRAL_ID ) );

		// Advance the clock so the stored value is newer than the check key.
		$this->mockTime++;
		$cache->rebuildBloomFilter( self::CENTRAL_ID );

		$status = $cache->getCachedBloomFilterStatus( self::CENTRAL_ID );

		$this->assertInstanceOf( \StatusValue::class, $status );
		$this->assertTrue( $status->isOK() );
		$this->assertTrue( $status->getValue()->exists( 'Main_Page' ) );
		$this->assertFalse( $status->getValue()->exists( 'Other_Page' ) );
	}

	public function testConstructor_throwsOnInvalidMaxItems() {
		$this->expectException( \InvalidArgumentException::class );
		new BookmarkBloomFilterCache(
			$this->createMock( ReadingListRepositoryFactory::class ),
			$this->cache,
			new NullLogger(),
			StatsFactory::newNull(),
			0
		);
	}
}
