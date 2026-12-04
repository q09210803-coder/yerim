import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Flame, LogIn } from 'lucide-react';
import {
  CATEGORIES,
  type EnrichedPost,
  type PurchaseStatus,
  type VoteChoice,
} from '../types/database';
import {
  calculateVotePercentages,
  formatCountdown,
  formatKRW,
} from '../utils/format';
import { ProductImage } from '../components/ProductImage';

interface RankingWishlistScreenProps {
  initialTab: 'ranking' | 'wishlist';
  posts: EnrichedPost[];
  loading: boolean;
  nowMs: number;
  currentUserId: string | null;
  onSelectPost: (postId: string) => void;
  onToggleBookmark: (post: EnrichedPost) => Promise<void>;
  onSaveDecision: (
    post: EnrichedPost,
    status: PurchaseStatus,
    selectedOption: VoteChoice | null,
    amountKrw: number
  ) => Promise<void>;
  onOpenAuth: () => void;
}

type WishlistFilter = 'all' | 'pending' | 'purchased' | 'skipped';

export function RankingWishlistScreen({
  initialTab,
  posts,
  loading,
  nowMs,
  currentUserId,
  onSelectPost,
  onToggleBookmark,
  onSaveDecision,
  onOpenAuth,
}: RankingWishlistScreenProps) {
  const [activeTab, setActiveTab] = useState<'ranking' | 'wishlist'>(initialTab);
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');
  const [wishlistFilter, setWishlistFilter] = useState<WishlistFilter>('all');
  const [comparisonPicker, setComparisonPicker] = useState<{
    post: EnrichedPost;
    status: PurchaseStatus;
  } | null>(null);

  // Sync tab when bottom nav triggers 'popular' vs 'wishlist'
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const filterCategories = ['전체', ...CATEGORIES];

  // Top 10 active posts ordered by total_votes
  const topPosts = useMemo(() => {
    return posts
      .filter((p) => {
        const cd = formatCountdown(p.deadline, nowMs);
        const catOk = selectedCategory === '전체' || p.category === selectedCategory;
        return !cd.expired && catOk;
      })
      .sort((a, b) => b.stats.total_votes - a.stats.total_votes)
      .slice(0, 10);
  }, [posts, selectedCategory, nowMs]);

  const bookmarkedPosts = useMemo(() => {
    return posts.filter((p) => p.userBookmarked);
  }, [posts]);

  const wishlistCounts = useMemo(() => {
    let pending = 0;
    let purchased = 0;
    let skipped = 0;
    for (const p of bookmarkedPosts) {
      const status = p.userPurchaseRecord?.status ?? 'pending';
      if (status === 'purchased') purchased += 1;
      else if (status === 'skipped') skipped += 1;
      else pending += 1;
    }
    return {
      all: bookmarkedPosts.length,
      pending,
      purchased,
      skipped,
    };
  }, [bookmarkedPosts]);

  const filteredWishlist = useMemo(() => {
    if (wishlistFilter === 'all') return bookmarkedPosts;
    return bookmarkedPosts.filter((p) => {
      const status = p.userPurchaseRecord?.status ?? 'pending';
      return status === wishlistFilter;
    });
  }, [bookmarkedPosts, wishlistFilter]);

  const handleWishlistDecision = async (
    e: React.MouseEvent,
    post: EnrichedPost,
    status: PurchaseStatus
  ) => {
    e.stopPropagation();
    if (!currentUserId) {
      onOpenAuth();
      return;
    }
    if (post.poll_type === 'comparison' && !post.userPurchaseRecord?.selected_option) {
      setComparisonPicker({ post, status });
      return;
    }
    const chosenOpt = post.userPurchaseRecord?.selected_option ?? null;
    const amount =
      post.poll_type === 'comparison' && chosenOpt === 'B'
        ? post.option_b_price_krw ?? post.price_krw
        : post.price_krw;
    await onSaveDecision(post, status, chosenOpt, amount);
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] pb-24 md:pb-10">
      <div className="max-w-[430px] md:max-w-5xl mx-auto px-4 pt-4 space-y-5">
        {/* Top Segmented Toggle */}
        <div className="grid grid-cols-2 bg-[#EFE6DC]/80 p-1 rounded-2xl max-w-md mx-auto md:mx-0">
          <button
            type="button"
            onClick={() => setActiveTab('ranking')}
            className={`py-2.5 rounded-xl text-[13px] font-bold transition-all ${
              activeTab === 'ranking'
                ? 'bg-white text-[#30292B] shadow-xs'
                : 'text-[#7D6C70] hover:text-[#30292B]'
            }`}
          >
            실시간 인기
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wishlist')}
            className={`py-2.5 rounded-xl text-[13px] font-bold transition-all ${
              activeTab === 'wishlist'
                ? 'bg-white text-[#30292B] shadow-xs'
                : 'text-[#7D6C70] hover:text-[#30292B]'
            }`}
          >
            내 위시리스트
          </button>
        </div>

        {/* RANKING VIEW */}
        {activeTab === 'ranking' && (
          <section className="space-y-3.5">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {filterCategories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`h-9 px-4 rounded-full text-[13px] font-bold whitespace-nowrap shrink-0 transition-all ${
                      active
                        ? 'bg-[#D65D86] text-white'
                        : 'bg-white border border-[#EFE6DC] text-[#5E5255]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-extrabold text-[#30292B]">
                실시간 인기 구매 고민 TOP 10
              </h2>
              <span className="px-2.5 py-1 rounded-full bg-[#F8DCE6] text-[#D65D86] text-[11px] font-bold whitespace-nowrap">
                투표 참여 많은 순
              </span>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-[22px] bg-white border border-[#F1E8DF] animate-pulse"
                  />
                ))}
              </div>
            ) : topPosts.length === 0 ? (
              <div className="bg-white rounded-[24px] p-8 border border-[#F1E8DF] text-center space-y-2">
                <p className="text-sm font-bold text-[#30292B]">
                  현재 투표가 진행 중인 인기 고민이 없어요
                </p>
                <p className="text-xs text-[#8C7B7E]">
                  다른 카테고리를 선택하거나 새로운 구매 고민을 등록해 보세요.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {topPosts.map((post, idx) => {
                  const rank = idx + 1;
                  const cd = formatCountdown(post.deadline, nowMs);
                  const { total, pctA, pctB } = calculateVotePercentages(
                    post.stats.votes_a,
                    post.stats.votes_b
                  );
                  const isComparison = post.poll_type === 'comparison';
                  const dominantIsB = pctB >= pctA;
                  const dominantPct = total === 0 ? 0 : dominantIsB ? pctB : pctA;
                  const dominantLabel =
                    total === 0
                      ? '투표 대기'
                      : isComparison
                        ? dominantIsB
                          ? `B ${dominantPct}%`
                          : `A ${dominantPct}%`
                        : dominantIsB
                          ? `참자 ${dominantPct}%`
                          : `사자 ${dominantPct}%`;
                  const barColor =
                    total === 0
                      ? 'bg-[#E9DFD4]'
                      : dominantIsB && !isComparison
                        ? 'bg-[#397565]'
                        : 'bg-[#D65D86]';

                  return (
                    <article
                      key={post.id}
                      onClick={() => onSelectPost(post.id)}
                      className="bg-white rounded-[22px] p-3.5 border border-[#F1E8DF] shadow-[0_2px_10px_rgba(48,41,43,0.03)] flex items-center gap-3.5 cursor-pointer hover:border-[#D65D86]/50 transition-colors"
                    >
                      <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-[#F6EFE7] shrink-0">
                        <ProductImage
                          src={post.image_urls?.[0] ?? null}
                          alt={post.title}
                          className="w-full h-full object-cover"
                          iconSize={20}
                        />
                        <span
                          className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shadow-xs ${
                            rank <= 3
                              ? 'bg-[#D65D86] text-white'
                              : 'bg-[#F8DCE6] text-[#30292B]'
                          }`}
                        >
                          {rank}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-[14px] font-extrabold text-[#30292B] truncate">
                              {post.title}
                            </h3>
                            <div className="text-[13px] font-bold text-[#30292B] tabular-nums">
                              {formatKRW(post.price_krw)}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleBookmark(post);
                            }}
                            className={`p-1.5 rounded-lg shrink-0 ${
                              post.userBookmarked ? 'text-[#D65D86]' : 'text-[#8C7B7E]'
                            }`}
                            aria-label="위시리스트 저장"
                          >
                            <Bookmark
                              size={17}
                              fill={post.userBookmarked ? '#D65D86' : 'none'}
                            />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                          <span className="text-[#D65D86] font-bold flex items-center gap-0.5">
                            <Flame size={12} />
                            {total}명 참여
                          </span>
                          <span className="text-[#B9AAAD]">·</span>
                          <span className="text-[#7D6C70]">{cd.compactLabel}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-[#F6EFE7] overflow-hidden">
                            <div
                              style={{ width: `${dominantPct}%` }}
                              className={`h-full rounded-full ${barColor}`}
                            />
                          </div>
                          <span
                            className={`text-[11px] font-extrabold whitespace-nowrap tabular-nums ${
                              total === 0
                                ? 'text-[#8C7B7E]'
                                : dominantIsB && !isComparison
                                  ? 'text-[#397565]'
                                  : 'text-[#D65D86]'
                            }`}
                          >
                            {dominantLabel}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* WISHLIST VIEW */}
        {activeTab === 'wishlist' && (
          <section className="space-y-3.5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[18px] font-extrabold text-[#30292B]">내 위시리스트</h2>
              <span className="text-xs font-semibold text-[#8C7B7E] tabular-nums">
                총 {wishlistCounts.all}개 저장됨
              </span>
            </div>

            {!currentUserId ? (
              <div className="bg-white rounded-[24px] p-8 border border-[#F1E8DF] text-center space-y-3">
                <p className="text-sm font-bold text-[#30292B]">
                  로그인 후 위시리스트를 관리할 수 있어요
                </p>
                <p className="text-xs text-[#8C7B7E]">
                  고민되는 상품을 저장하고 구매 완료·포기 여부를 기록해 보세요.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-[#D65D86] text-white text-xs font-bold"
                >
                  <LogIn size={14} />
                  <span>로그인하러 가기</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {(
                    [
                      { key: 'all', label: `전체 ${wishlistCounts.all}` },
                      { key: 'pending', label: `구매 예정 ${wishlistCounts.pending}` },
                      { key: 'purchased', label: `구매 완료 ${wishlistCounts.purchased}` },
                      { key: 'skipped', label: `구매 포기 ${wishlistCounts.skipped}` },
                    ] as const
                  ).map((tab) => {
                    const active = wishlistFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setWishlistFilter(tab.key)}
                        className={`h-8 px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                          active
                            ? 'bg-[#D65D86] text-white'
                            : 'bg-white border border-[#EFE6DC] text-[#5E5255]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {filteredWishlist.length === 0 ? (
                  <div className="bg-white rounded-[24px] p-8 border border-[#F1E8DF] text-center space-y-2">
                    <p className="text-sm font-bold text-[#30292B]">
                      저장한 상품이 아직 없어요
                    </p>
                    <p className="text-xs text-[#8C7B7E]">
                      피드에서 북마크 아이콘을 눌러 위시리스트에 담아보세요.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {filteredWishlist.map((post) => {
                      const status: PurchaseStatus =
                        post.userPurchaseRecord?.status ?? 'pending';
                      const { total, pctA, pctB } = calculateVotePercentages(
                        post.stats.votes_a,
                        post.stats.votes_b
                      );
                      const isComparison = post.poll_type === 'comparison';
                      const recordAmount = post.userPurchaseRecord?.amount_krw ?? post.price_krw;

                      const badgeText =
                        status === 'purchased'
                          ? '구매 완료'
                          : status === 'skipped'
                            ? '구매 포기'
                            : '구매 예정';

                      const badgeClass =
                        status === 'purchased'
                          ? 'bg-[#D65D86] text-white'
                          : status === 'skipped'
                            ? 'bg-[#397565] text-white'
                            : 'bg-[#F8DCE6] text-[#30292B]';

                      return (
                        <article
                          key={post.id}
                          onClick={() => onSelectPost(post.id)}
                          className="bg-white rounded-[22px] overflow-hidden border border-[#F1E8DF] shadow-[0_2px_10px_rgba(48,41,43,0.03)] flex flex-col justify-between cursor-pointer hover:border-[#D65D86]/50 transition-colors"
                        >
                          <div>
                            <div className="relative h-40 bg-[#F6EFE7]">
                              <ProductImage
                                src={post.image_urls?.[0] ?? null}
                                alt={post.title}
                                className="w-full h-full object-cover"
                              />
                              <span
                                className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}`}
                              >
                                {badgeText}
                              </span>
                            </div>

                            <div className="p-3 space-y-1">
                              <h3 className="text-[13px] font-extrabold text-[#30292B] line-clamp-1">
                                {post.title}
                              </h3>
                              <div className="text-[15px] font-extrabold text-[#30292B] tabular-nums">
                                {formatKRW(recordAmount)}
                              </div>
                              <p
                                className={`text-[11px] font-semibold leading-snug tabular-nums ${
                                  status === 'skipped' ? 'text-[#397565]' : 'text-[#7D6C70]'
                                }`}
                              >
                                {status === 'skipped'
                                  ? `${isComparison ? `B ${pctB}%` : `참자 ${pctB}%`} · ${formatKRW(
                                      recordAmount
                                    )} 절약`
                                  : isComparison
                                    ? `A ${pctA}% vs B ${pctB}% · ${total}명`
                                    : `${pctA >= pctB ? `사자 ${pctA}%` : `참자 ${pctB}%`} · ${total}명`}
                              </p>
                            </div>
                          </div>

                          <div className="px-3 pb-3 grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => handleWishlistDecision(e, post, 'purchased')}
                              className={`h-8 rounded-xl text-[11px] font-bold transition-colors ${
                                status === 'purchased'
                                  ? 'bg-[#D65D86] text-white'
                                  : 'bg-white border border-[#EAE0D5] text-[#D65D86] hover:bg-[#FFF9F1]'
                              }`}
                            >
                              {status === 'purchased' ? '확정됨' : '구매 확정'}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handleWishlistDecision(e, post, 'skipped')}
                              className={`h-8 rounded-xl text-[11px] font-bold transition-colors ${
                                status === 'skipped'
                                  ? 'bg-[#397565] text-white'
                                  : 'bg-white border border-[#EAE0D5] text-[#397565] hover:bg-[#FFF9F1]'
                              }`}
                            >
                              {status === 'skipped' ? '포기됨' : '포기'}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {/* Comparison Option Picker Modal for Wishlist Actions */}
      {comparisonPicker && (
        <div className="fixed inset-0 z-50 bg-[#30292B]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-[24px] p-5 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-extrabold text-[#30292B]">
                어느 상품을 {comparisonPicker.status === 'purchased' ? '구매 확정' : '포기'}하셨나요?
              </h3>
              <p className="text-xs text-[#7D6C70] mt-1">
                선택한 상품의 금액으로 소비·절약 통계에 반영됩니다.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={async () => {
                  const { post, status } = comparisonPicker;
                  setComparisonPicker(null);
                  await onSaveDecision(post, status, 'A', post.price_krw);
                }}
                className="w-full p-3.5 rounded-2xl border border-[#EAE0D5] hover:border-[#D65D86] text-left flex items-center justify-between"
              >
                <span className="text-sm font-bold text-[#30292B] truncate">
                  A: {comparisonPicker.post.option_a || comparisonPicker.post.title}
                </span>
                <span className="text-sm font-extrabold text-[#D65D86] tabular-nums shrink-0">
                  {formatKRW(comparisonPicker.post.price_krw)}
                </span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const { post, status } = comparisonPicker;
                  setComparisonPicker(null);
                  await onSaveDecision(
                    post,
                    status,
                    'B',
                    post.option_b_price_krw ?? post.price_krw
                  );
                }}
                className="w-full p-3.5 rounded-2xl border border-[#EAE0D5] hover:border-[#D65D86] text-left flex items-center justify-between"
              >
                <span className="text-sm font-bold text-[#30292B] truncate">
                  B: {comparisonPicker.post.option_b || 'B 상품'}
                </span>
                <span className="text-sm font-extrabold text-[#397565] tabular-nums shrink-0">
                  {formatKRW(
                    comparisonPicker.post.option_b_price_krw ?? comparisonPicker.post.price_krw
                  )}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setComparisonPicker(null)}
              className="w-full h-10 rounded-xl bg-[#F6EFE7] text-xs font-bold text-[#5E5255]"
            >
              취소
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
