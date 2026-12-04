import { useMemo, useState } from 'react';
import {
  Bell,
  Bookmark,
  ChevronDown,
  Clock,
  Heart,
  LogIn,
  MessageCircle,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { CATEGORIES, type EnrichedPost, type VoteChoice } from '../types/database';
import {
  calculateVotePercentages,
  formatCountdown,
  formatKRW,
} from '../utils/format';
import { Avatar } from '../components/Avatar';
import { ProductImage } from '../components/ProductImage';

interface HomeFeedScreenProps {
  posts: EnrichedPost[];
  loading: boolean;
  nowMs: number;
  isGuest: boolean;
  onOpenAuth: () => void;
  onSelectPost: (postId: string) => void;
  onVote: (post: EnrichedPost, choice: VoteChoice) => Promise<void>;
  onToggleLike: (post: EnrichedPost) => Promise<void>;
  onToggleBookmark: (post: EnrichedPost) => Promise<void>;
  onOpenCreate: () => void;
}

export function HomeFeedScreen({
  posts,
  loading,
  nowMs,
  isGuest,
  onOpenAuth,
  onSelectPost,
  onVote,
  onToggleLike,
  onToggleBookmark,
  onOpenCreate,
}: HomeFeedScreenProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');
  const [sortBy, setSortBy] = useState<'latest' | 'popular'>('latest');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [busyVoteId, setBusyVoteId] = useState<string | null>(null);

  const filterCategories = ['전체', ...CATEGORIES];

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = posts.filter((post) => {
      const catMatch = selectedCategory === '전체' || post.category === selectedCategory;
      const searchMatch =
        !q ||
        post.title.toLowerCase().includes(q) ||
        (post.description ?? '').toLowerCase().includes(q);
      return catMatch && searchMatch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'popular') {
        const diff = b.stats.total_votes - a.stats.total_votes;
        if (diff !== 0) return diff;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [posts, selectedCategory, searchQuery, sortBy]);

  const activeCount = useMemo(() => {
    return filteredPosts.filter((p) => !formatCountdown(p.deadline, nowMs).expired).length;
  }, [filteredPosts, nowMs]);

  const closingSoonPosts = useMemo(() => {
    return posts
      .filter((p) => {
        const ms = new Date(p.deadline).getTime() - nowMs;
        return ms > 0 && ms <= 6 * 3600 * 1000;
      })
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
      .slice(0, 5);
  }, [posts, nowMs]);

  const handleVoteClick = async (
    e: React.MouseEvent,
    post: EnrichedPost,
    choice: VoteChoice
  ) => {
    e.stopPropagation();
    setBusyVoteId(post.id);
    try {
      await onVote(post, choice);
    } finally {
      setBusyVoteId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] pb-24 md:pb-10">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-[#FFF9F1]/95 backdrop-blur-md border-b border-[#EFE6DC]/70">
        <div className="max-w-[430px] md:max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-[19px] font-extrabold tracking-tight text-[#30292B] md:hidden">
              BUY OR NOT?
            </h1>
            <h1 className="hidden md:block text-[19px] font-extrabold tracking-tight text-[#30292B]">
              커뮤니티 피드
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {isGuest && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-9 px-3 rounded-full bg-[#F8DCE6] text-[#30292B] text-xs font-bold flex items-center gap-1 hover:bg-[#F3CBD9] transition-colors whitespace-nowrap"
              >
                <LogIn size={14} />
                <span>로그인</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                searchOpen
                  ? 'bg-[#D65D86] border-[#D65D86] text-white'
                  : 'bg-white border-[#EFE6DC] text-[#30292B] hover:border-[#D65D86]'
              }`}
              aria-label="상품명 검색"
            >
              <Search size={18} />
            </button>
            <button
              type="button"
              onClick={() => setAlertsOpen((prev) => !prev)}
              className="relative w-10 h-10 rounded-full bg-white border border-[#EFE6DC] text-[#30292B] hover:border-[#D65D86] flex items-center justify-center transition-colors"
              aria-label="마감 임박 고민 알림"
            >
              <Bell size={18} />
              {closingSoonPosts.length > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#D65D86]" />
              )}
            </button>
          </div>
        </div>

        {/* Inline Search Input */}
        {searchOpen && (
          <div className="max-w-[430px] md:max-w-5xl mx-auto px-4 pb-3">
            <div className="relative flex items-center">
              <Search size={16} className="absolute left-3.5 text-[#9E8B8E]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="상품명이나 고민 키워드를 검색해 보세요"
                className="w-full h-11 pl-10 pr-10 rounded-2xl bg-white border border-[#EAE0D5] text-sm text-[#30292B] placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[#8C7B7E] hover:text-[#30292B]"
                  aria-label="검색어 지우기"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Closing Soon Notification Dropdown */}
        {alertsOpen && (
          <div className="max-w-[430px] md:max-w-5xl mx-auto px-4 pb-3">
            <div className="bg-white rounded-2xl border border-[#EFE6DC] shadow-md p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#30292B]">
                  6시간 이내 마감 임박 고민
                </span>
                <button
                  type="button"
                  onClick={() => setAlertsOpen(false)}
                  className="text-xs font-semibold text-[#8C7B7E] hover:text-[#30292B]"
                >
                  닫기
                </button>
              </div>
              {closingSoonPosts.length === 0 ? (
                <p className="text-xs text-[#8C7B7E] py-2">
                  현재 6시간 이내 마감 예정인 고민이 없어요.
                </p>
              ) : (
                <div className="divide-y divide-[#F6EFE7]">
                  {closingSoonPosts.map((item) => {
                    const cd = formatCountdown(item.deadline, nowMs);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          onSelectPost(item.id);
                        }}
                        className="w-full py-2 flex items-center justify-between gap-3 text-left hover:bg-[#FFF9F1] rounded-lg px-1.5 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#30292B] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[#8C7B7E] tabular-nums">
                            {formatKRW(item.price_krw)} · {item.stats.total_votes}명 참여
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-[#D65D86] whitespace-nowrap tabular-nums">
                          {cd.compactLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="max-w-[430px] md:max-w-5xl mx-auto px-4 pt-3 space-y-3.5">
        {/* Category Filter Pills */}
        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
          role="tablist"
          aria-label="카테고리 필터"
        >
          {filterCategories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`h-9 px-4 rounded-full text-[13px] font-bold whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'bg-[#D65D86] text-white shadow-xs'
                    : 'bg-white text-[#5E5255] border border-[#EFE6DC] hover:border-[#D65D86]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Count & Sort Row */}
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[13px] font-semibold text-[#6A5C5F] tabular-nums">
            진행 중인 고민 {activeCount}건
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setSortBy((prev) => (prev === 'latest' ? 'popular' : 'latest'))}
              className="flex items-center gap-1 text-[13px] font-bold text-[#30292B] py-1.5 px-2 rounded-lg hover:bg-white/70 transition-colors"
            >
              <span>{sortBy === 'latest' ? '최신순' : '인기순'}</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-white rounded-[24px] p-4 border border-[#F1E8DF] space-y-3 animate-pulse"
              >
                <div className="w-full h-56 rounded-[18px] bg-[#F6EFE7]" />
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#F6EFE7]" />
                  <div className="h-4 w-28 rounded bg-[#F6EFE7]" />
                </div>
                <div className="h-5 w-3/4 rounded bg-[#F6EFE7]" />
                <div className="h-20 rounded-2xl bg-[#F6EFE7]" />
              </div>
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          /* Empty State */
          <div className="bg-white rounded-[24px] p-8 border border-[#F1E8DF] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#F8DCE6] text-[#D65D86] flex items-center justify-center mx-auto">
              <Sparkles size={22} />
            </div>
            <h2 className="text-base font-extrabold text-[#30292B]">
              {searchQuery ? '검색 결과가 없어요' : '아직 등록된 구매 고민이 없어요'}
            </h2>
            <p className="text-xs text-[#7D6C70] leading-relaxed">
              {searchQuery
                ? '다른 상품명이나 카테고리로 다시 찾아보세요.'
                : '첫 번째 구매 고민을 올려 커뮤니티 의견을 들어보세요.'}
            </p>
            <div className="pt-1 flex justify-center gap-2">
              {searchQuery || selectedCategory !== '전체' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('전체');
                  }}
                  className="px-4 py-2.5 rounded-2xl bg-[#F6EFE7] text-[#30292B] text-xs font-bold"
                >
                  필터 초기화
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenCreate}
                  className="px-5 py-2.5 rounded-2xl bg-[#D65D86] text-white text-xs font-bold"
                >
                  구매 고민 올리기
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Feed Cards Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {filteredPosts.map((post) => {
              const countdown = formatCountdown(post.deadline, nowMs);
              const { total, pctA, pctB } = calculateVotePercentages(
                post.stats.votes_a,
                post.stats.votes_b
              );
              const isComparison = post.poll_type === 'comparison';
              const authorName = post.author?.nickname || 'BUY OR NOT?';
              const primaryImg = post.image_urls?.[0] ?? null;
              const voteDisabled = countdown.expired || post.userVote !== null || busyVoteId === post.id;

              const labelA = isComparison ? 'A 선택' : '사자';
              const labelB = isComparison ? 'B 선택' : '참자';

              return (
                <article
                  key={post.id}
                  onClick={() => onSelectPost(post.id)}
                  className="bg-white rounded-[24px] p-4 border border-[#F1E8DF] shadow-[0_2px_12px_rgba(48,41,43,0.03)] cursor-pointer hover:border-[#E7D7CB] transition-colors space-y-3.5"
                >
                  {/* Top Image Frame */}
                  <div className="relative rounded-[18px] overflow-hidden bg-[#F6EFE7]">
                    <ProductImage
                      src={primaryImg}
                      alt={post.title}
                      className="w-full h-[250px] object-cover"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-xs text-[11px] font-bold text-[#30292B] shadow-xs">
                        {isComparison ? 'A VS B' : '사자 VS 참자'}
                      </span>
                      {post.is_demo && (
                        <span className="px-2.5 py-1 rounded-full bg-[#30292B]/80 text-[11px] font-semibold text-white">
                          예시 게시물
                        </span>
                      )}
                    </div>
                    {isComparison && post.option_b_image_url && (
                      <div className="absolute bottom-3 right-3 w-16 h-16 rounded-xl overflow-hidden border-2 border-white shadow-md bg-white">
                        <ProductImage
                          src={post.option_b_image_url}
                          alt={post.option_b || 'B 상품'}
                          className="w-full h-full object-cover"
                          iconSize={16}
                        />
                        <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-[#30292B]/80 text-[9px] font-bold text-white">
                          B
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Author + Category + Countdown Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar src={post.author?.avatar_url} name={authorName} size="sm" />
                      <span className="text-[13px] font-bold text-[#30292B] truncate">
                        {authorName}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F6EFE7] text-[11px] font-semibold text-[#5E5255] shrink-0">
                        {post.category}
                      </span>
                    </div>

                    <div
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0 tabular-nums ${
                        countdown.expired
                          ? 'bg-[#EFE6DC] text-[#7D6C70]'
                          : 'bg-[#F8DCE6] text-[#D65D86]'
                      }`}
                    >
                      <Clock size={12} />
                      <span>{countdown.label}</span>
                    </div>
                  </div>

                  {/* Title, Price, Description */}
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="text-[16px] font-extrabold text-[#30292B] leading-snug line-clamp-1">
                        {post.title}
                      </h2>
                      <span className="text-[15px] font-extrabold text-[#30292B] tabular-nums whitespace-nowrap shrink-0">
                        {formatKRW(post.price_krw)}
                      </span>
                    </div>
                    {isComparison && post.option_b && (
                      <p className="text-[11px] font-semibold text-[#7D6C70] truncate">
                        A: {post.option_a || post.title} ({formatKRW(post.price_krw)}) · B:{' '}
                        {post.option_b} (
                        {formatKRW(post.option_b_price_krw ?? post.price_krw)})
                      </p>
                    )}
                    {post.description && (
                      <p className="text-[13px] text-[#5E5255] leading-relaxed line-clamp-2">
                        {post.description}
                      </p>
                    )}
                  </div>

                  {/* Interactive Vote Panel */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="bg-[#F7F1E8] rounded-[18px] p-3 space-y-2.5"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={voteDisabled}
                        onClick={(e) => handleVoteClick(e, post, 'A')}
                        className={`h-10 rounded-xl text-[13px] font-extrabold transition-all flex items-center justify-center px-2 truncate ${
                          post.userVote === 'A'
                            ? isComparison
                              ? 'bg-[#30292B] text-white shadow-xs'
                              : 'bg-[#D65D86] text-white shadow-xs'
                            : 'bg-white text-[#30292B] hover:bg-[#FFF9F1] border border-[#EAE0D5]'
                        } disabled:cursor-default ${
                          post.userVote !== null && post.userVote !== 'A' ? 'opacity-65' : ''
                        }`}
                      >
                        {labelA}
                      </button>

                      <button
                        type="button"
                        disabled={voteDisabled}
                        onClick={(e) => handleVoteClick(e, post, 'B')}
                        className={`h-10 rounded-xl text-[13px] font-extrabold transition-all flex items-center justify-center px-2 truncate ${
                          post.userVote === 'B'
                            ? isComparison
                              ? 'bg-[#D65D86] text-white shadow-xs'
                              : 'bg-[#397565] text-white shadow-xs'
                            : !isComparison && total > 0 && pctB >= pctA && post.userVote === null
                              ? 'bg-[#397565] text-white hover:bg-[#2F6355]'
                              : isComparison && total > 0 && pctB > pctA && post.userVote === null
                                ? 'bg-[#D65D86] text-white hover:bg-[#C34E76]'
                                : 'bg-white text-[#30292B] hover:bg-[#FFF9F1] border border-[#EAE0D5]'
                        } disabled:cursor-default ${
                          post.userVote !== null && post.userVote !== 'B' ? 'opacity-65' : ''
                        }`}
                      >
                        {labelB}
                      </button>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2 w-full rounded-full bg-[#E9DFD4] overflow-hidden flex">
                      {total > 0 && (
                        <>
                          <div
                            style={{ width: `${pctA}%` }}
                            className={`h-full transition-all duration-300 ${
                              isComparison ? 'bg-[#E9DFD4]' : 'bg-[#D65D86]'
                            }`}
                          />
                          <div
                            style={{ width: `${pctB}%` }}
                            className={`h-full transition-all duration-300 ${
                              isComparison ? 'bg-[#D65D86]' : 'bg-[#397565]'
                            }`}
                          />
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[12px] font-bold tabular-nums">
                      <span className="text-[#30292B]">
                        {isComparison
                          ? `A ${pctA}% vs B ${pctB}%`
                          : `사자 ${pctA}% vs 참자 ${pctB}%`}
                      </span>
                      <span className="text-[#6A5C5F] font-semibold">
                        실시간 {total.toLocaleString('ko-KR')}명 참여 중
                      </span>
                    </div>
                  </div>

                  {/* Card Footer: Likes, Comments, Bookmark */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between pt-0.5 text-[#6A5C5F]"
                  >
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => onToggleLike(post)}
                        className={`flex items-center gap-1.5 min-h-[36px] text-[13px] font-semibold tabular-nums transition-colors ${
                          post.userLiked ? 'text-[#D65D86]' : 'hover:text-[#30292B]'
                        }`}
                        aria-label="좋아요"
                      >
                        <Heart
                          size={18}
                          fill={post.userLiked ? '#D65D86' : 'none'}
                          strokeWidth={1.9}
                        />
                        <span>{post.stats.like_count}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectPost(post.id)}
                        className="flex items-center gap-1.5 min-h-[36px] text-[13px] font-semibold tabular-nums hover:text-[#30292B] transition-colors"
                        aria-label="댓글 보기"
                      >
                        <MessageCircle size={18} strokeWidth={1.9} />
                        <span>{post.stats.comment_count}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(post)}
                      className={`min-w-[36px] min-h-[36px] flex items-center justify-end transition-colors ${
                        post.userBookmarked ? 'text-[#D65D86]' : 'hover:text-[#30292B]'
                      }`}
                      aria-label="위시리스트 저장"
                    >
                      <Bookmark
                        size={19}
                        fill={post.userBookmarked ? '#D65D86' : 'none'}
                        strokeWidth={1.9}
                      />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
