import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  ExternalLink,
  Heart,
  MoreHorizontal,
  Pencil,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import type {
  EnrichedComment,
  EnrichedPost,
  PurchaseStatus,
  VoteChoice,
} from '../types/database';
import {
  calculateVotePercentages,
  formatCountdown,
  formatKRW,
  formatRelativeTime,
  sanitizeHttpUrl,
} from '../utils/format';
import { Avatar } from '../components/Avatar';
import { ProductImage } from '../components/ProductImage';

interface PostDetailScreenProps {
  post: EnrichedPost | null;
  comments: EnrichedComment[];
  loading: boolean;
  nowMs: number;
  currentUserId: string | null;
  onBack: () => void;
  onVote: (post: EnrichedPost, choice: VoteChoice) => Promise<void>;
  onToggleLike: (post: EnrichedPost) => Promise<void>;
  onToggleBookmark: (post: EnrichedPost) => Promise<void>;
  onSubmitComment: (content: string, recommendation: VoteChoice) => Promise<void>;
  onSaveDecision: (
    post: EnrichedPost,
    status: PurchaseStatus,
    selectedOption: VoteChoice | null,
    amountKrw: number
  ) => Promise<void>;
  onEditPost: (post: EnrichedPost) => void;
  onDeletePost: (post: EnrichedPost) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function PostDetailScreen({
  post,
  comments,
  loading,
  nowMs,
  currentUserId,
  onBack,
  onVote,
  onToggleLike,
  onToggleBookmark,
  onSubmitComment,
  onSaveDecision,
  onEditPost,
  onDeletePost,
  onNotify,
}: PostDetailScreenProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [showCompareCards, setShowCompareCards] = useState(false);
  const [commentFilter, setCommentFilter] = useState<'all' | 'A' | 'B'>('all');
  const [commentText, setCommentText] = useState('');
  const [commentRec, setCommentRec] = useState<VoteChoice>('B');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [selectedDecisionOpt, setSelectedDecisionOpt] = useState<VoteChoice>('A');
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setSlideIndex(0);
    setShowCompareCards(false);
    setMenuOpen(false);
    setConfirmDelete(false);
    if (post?.userPurchaseRecord?.selected_option) {
      setSelectedDecisionOpt(post.userPurchaseRecord.selected_option);
    } else {
      setSelectedDecisionOpt('A');
    }
  }, [post?.id, post?.userPurchaseRecord?.selected_option]);

  const slides = useMemo(() => {
    if (!post) return [];
    const list = [...(post.image_urls ?? [])].filter(Boolean);
    if (post.poll_type === 'comparison' && post.option_b_image_url) {
      if (!list.includes(post.option_b_image_url)) {
        list.push(post.option_b_image_url);
      }
    }
    return list;
  }, [post]);

  const filteredComments = useMemo(() => {
    if (commentFilter === 'all') return comments;
    return comments.filter((c) => c.recommendation === commentFilter);
  }, [comments, commentFilter]);

  if (loading || !post) {
    return (
      <div className="min-h-screen bg-[#FFF9F1] pb-24">
        <header className="sticky top-0 z-30 bg-[#FFF9F1]/95 backdrop-blur-md border-b border-[#EFE6DC]">
          <div className="max-w-[430px] md:max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-full bg-white border border-[#EFE6DC] flex items-center justify-center"
              aria-label="뒤로 가기"
            >
              <ArrowLeft size={18} />
            </button>
            <span className="text-[15px] font-extrabold text-[#30292B]">구매 고민 상세</span>
            <div className="w-10" />
          </div>
        </header>
        <div className="max-w-[430px] md:max-w-4xl mx-auto p-4 space-y-4 animate-pulse">
          <div className="h-[340px] rounded-[24px] bg-[#F6EFE7]" />
          <div className="h-8 w-2/3 rounded bg-[#F6EFE7]" />
          <div className="h-32 rounded-[20px] bg-white" />
        </div>
      </div>
    );
  }

  const isOwner = Boolean(currentUserId && post.user_id === currentUserId);
  const isComparison = post.poll_type === 'comparison';
  const countdown = formatCountdown(post.deadline, nowMs);
  const { total, pctA, pctB } = calculateVotePercentages(
    post.stats.votes_a,
    post.stats.votes_b
  );
  const safeExternalUrl = sanitizeHttpUrl(post.product_url);
  const authorName = post.author?.nickname || 'BUY OR NOT?';
  const voteDisabled = countdown.expired || post.userVote !== null;

  const decisionAmount =
    isComparison && selectedDecisionOpt === 'B'
      ? post.option_b_price_krw ?? post.price_krw
      : post.price_krw;

  const labelA = isComparison ? post.option_a || 'A 상품' : '사자';
  const labelB = isComparison ? post.option_b || 'B 상품' : '참자';

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `BUY OR NOT? · ${post.title}`,
          text: `${post.title} (${formatKRW(post.price_krw)}) - 사자 VS 참자 투표해 주세요!`,
          url: shareUrl,
        });
        return;
      } catch {
        // user canceled share
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify('success', '고민 링크가 클립보드에 복사되었어요.');
    } catch {
      onNotify('info', '브라우저 주소창의 링크를 복사해 공유해 주세요.');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSubmittingComment(true);
    try {
      await onSubmitComment(commentText, commentRec);
      setCommentText('');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDecision = async (status: PurchaseStatus) => {
    setDecisionBusy(true);
    try {
      await onSaveDecision(
        post,
        status,
        isComparison ? selectedDecisionOpt : null,
        decisionAmount
      );
    } finally {
      setDecisionBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] pb-28">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FFF9F1]/95 backdrop-blur-md border-b border-[#EFE6DC]/70">
        <div className="max-w-[430px] md:max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-full bg-white border border-[#EFE6DC] flex items-center justify-center text-[#30292B] hover:border-[#D65D86] shrink-0"
              aria-label="뒤로 가기"
            >
              <ArrowLeft size={18} />
            </button>
            <h1 className="text-[16px] font-extrabold text-[#30292B] truncate">
              구매 고민 상세
            </h1>
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={handleShare}
              className="w-10 h-10 rounded-full bg-white border border-[#EFE6DC] flex items-center justify-center text-[#30292B] hover:border-[#D65D86]"
              aria-label="공유하기"
            >
              <Share2 size={17} />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="w-10 h-10 rounded-full bg-white border border-[#EFE6DC] flex items-center justify-center text-[#30292B] hover:border-[#D65D86]"
              aria-label="더보기 메뉴"
            >
              <MoreHorizontal size={18} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-12 w-44 bg-white rounded-2xl border border-[#EFE6DC] shadow-lg py-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleBookmark(post);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#30292B] hover:bg-[#FFF9F1] flex items-center gap-2"
                >
                  <Bookmark size={14} />
                  <span>{post.userBookmarked ? '위시리스트에서 제거' : '위시리스트에 저장'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleLike(post);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#30292B] hover:bg-[#FFF9F1] flex items-center gap-2"
                >
                  <Heart size={14} />
                  <span>{post.userLiked ? '좋아요 취소' : '좋아요'}</span>
                </button>
                {isOwner && (
                  <>
                    <div className="my-1 border-t border-[#F6EFE7]" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onEditPost(post);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#30292B] hover:bg-[#FFF9F1] flex items-center gap-2"
                    >
                      <Pencil size={14} />
                      <span>고민 수정하기</span>
                    </button>
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#D65D86] hover:bg-[#FFF9F1] flex items-center gap-2"
                      >
                        <Trash2 size={14} />
                        <span>고민 삭제하기</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          setMenuOpen(false);
                          await onDeletePost(post);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-extrabold text-white bg-[#D65D86] flex items-center gap-2"
                      >
                        <Trash2 size={14} />
                        <span>정말 삭제할까요?</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[430px] md:max-w-4xl mx-auto px-4 pt-3 space-y-4">
        <div className="md:grid md:grid-cols-12 md:gap-6 md:items-start space-y-4 md:space-y-0">
          {/* Left Column on Desktop: Carousel & Comparison */}
          <div className="md:col-span-6 space-y-2.5">
            <div className="relative rounded-[24px] overflow-hidden bg-white border border-[#F1E8DF]">
              <ProductImage
                src={slides[slideIndex] ?? null}
                alt={post.title}
                className="w-full h-[350px] object-cover"
              />

              {slides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev === 0 ? slides.length - 1 : prev - 1))
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-[#30292B] shadow-sm flex items-center justify-center hover:bg-white"
                    aria-label="이전 이미지"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev === slides.length - 1 ? 0 : prev + 1))
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-[#30292B] shadow-sm flex items-center justify-center hover:bg-white"
                    aria-label="다음 이미지"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}

              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-[#30292B]/75 text-white text-[11px] font-bold tabular-nums">
                {slides.length > 0 ? `${slideIndex + 1}/${slides.length}` : '0/0'}
              </div>
            </div>

            {isComparison && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowCompareCards((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#EFE6DC] text-xs font-bold text-[#30292B] hover:border-[#D65D86]"
                >
                  <Columns2 size={14} />
                  <span>{showCompareCards ? '비교 카드 접기' : 'A·B 비교 카드 보기'}</span>
                </button>
              </div>
            )}

            {isComparison && showCompareCards && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white rounded-2xl p-2.5 border border-[#EFE6DC] space-y-2">
                  <div className="relative rounded-xl overflow-hidden">
                    <ProductImage
                      src={post.image_urls?.[0] ?? null}
                      alt={labelA}
                      className="w-full h-28 object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#30292B] text-white text-[10px] font-bold">
                      A
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[#30292B] line-clamp-1">{labelA}</div>
                  <div className="text-xs font-extrabold text-[#D65D86] tabular-nums">
                    {formatKRW(post.price_krw)}
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-2.5 border border-[#EFE6DC] space-y-2">
                  <div className="relative rounded-xl overflow-hidden">
                    <ProductImage
                      src={post.option_b_image_url || post.image_urls?.[1] || null}
                      alt={labelB}
                      className="w-full h-28 object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#D65D86] text-white text-[10px] font-bold">
                      B
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[#30292B] line-clamp-1">{labelB}</div>
                  <div className="text-xs font-extrabold text-[#30292B] tabular-nums">
                    {formatKRW(post.option_b_price_krw ?? post.price_krw)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column on Desktop: Product Info, Author, Vote, Decision */}
          <div className="md:col-span-6 space-y-4">
            {/* Product Meta & Price */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-full bg-[#F8DCE6] text-[#D65D86] text-xs font-bold">
                    {post.category}
                  </span>
                  {post.is_demo && (
                    <span className="px-2.5 py-1 rounded-full bg-[#30292B] text-white text-[11px] font-semibold">
                      예시 게시물
                    </span>
                  )}
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 tabular-nums ${
                    countdown.expired
                      ? 'bg-[#EFE6DC] text-[#7D6C70]'
                      : 'bg-[#F8DCE6] text-[#D65D86]'
                  }`}
                >
                  <Clock size={13} />
                  <span>
                    {countdown.expired ? '투표 마감' : `투표 마감까지 ${countdown.label.replace(' 남음', '')}`}
                  </span>
                </span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-extrabold text-[#30292B] leading-snug">
                    {post.title}
                  </h2>
                  <div className="text-[24px] font-extrabold text-[#30292B] tabular-nums mt-0.5">
                    {formatKRW(post.price_krw)}
                  </div>
                </div>

                {safeExternalUrl && (
                  <a
                    href={safeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl bg-white border border-[#EAE0D5] text-xs font-bold text-[#30292B] hover:border-[#D65D86] inline-flex items-center gap-1.5 shrink-0 mt-1"
                  >
                    <span>판매처 보기</span>
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </section>

            {/* Author & Description Card */}
            <section className="bg-white rounded-[20px] p-4 border border-[#F1E8DF] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Avatar src={post.author?.avatar_url} name={authorName} size="md" />
                  <div>
                    <div className="text-[14px] font-extrabold text-[#30292B]">{authorName}</div>
                    <div className="text-xs text-[#8C7B7E]">
                      {post.author?.bio ? `${post.author.bio} · ` : ''}
                      {formatRelativeTime(post.created_at)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleLike(post)}
                    className={`h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 tabular-nums ${
                      post.userLiked
                        ? 'bg-[#F8DCE6] border-[#D65D86] text-[#D65D86]'
                        : 'bg-white border-[#EFE6DC] text-[#6A5C5F]'
                    }`}
                  >
                    <Heart size={14} fill={post.userLiked ? '#D65D86' : 'none'} />
                    <span>{post.stats.like_count}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(post)}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                      post.userBookmarked
                        ? 'bg-[#F8DCE6] border-[#D65D86] text-[#D65D86]'
                        : 'bg-white border-[#EFE6DC] text-[#6A5C5F]'
                    }`}
                    aria-label="위시리스트 저장"
                  >
                    <Bookmark size={15} fill={post.userBookmarked ? '#D65D86' : 'none'} />
                  </button>
                </div>
              </div>

              {post.description && (
                <p className="text-[14px] text-[#30292B] leading-[1.65] whitespace-pre-line">
                  {post.description}
                </p>
              )}
            </section>

            {/* Community Live Vote Card */}
            <section className="bg-white rounded-[20px] p-4 border border-[#F1E8DF] space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-extrabold text-[#30292B]">커뮤니티 실시간 투표</h3>
                <span className="text-xs font-semibold text-[#6A5C5F] tabular-nums">
                  총 {total.toLocaleString('ko-KR')}명 참여
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={voteDisabled}
                  onClick={() => onVote(post, 'A')}
                  className={`h-11 rounded-2xl text-sm font-extrabold transition-all px-3 truncate ${
                    post.userVote === 'A'
                      ? 'bg-[#D65D86] text-white'
                      : 'bg-[#F8DCE6] text-[#30292B] hover:bg-[#F3CBD9]'
                  } disabled:opacity-75`}
                >
                  {isComparison ? `A · ${labelA}` : '사자'}
                </button>
                <button
                  type="button"
                  disabled={voteDisabled}
                  onClick={() => onVote(post, 'B')}
                  className={`h-11 rounded-2xl text-sm font-extrabold transition-all px-3 truncate ${
                    post.userVote === 'B'
                      ? 'bg-[#397565] text-white'
                      : 'bg-[#397565] text-white hover:bg-[#2E6254]'
                  } disabled:opacity-75`}
                >
                  {isComparison ? `B · ${labelB}` : '참자'}
                </button>
              </div>

              {/* Dual Progress Bars */}
              <div className="space-y-2.5 pt-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#397565]">
                      {isComparison ? `B · ${labelB}` : '참자'}{' '}
                      {total > 0 && pctB >= pctA ? '(추천 우세)' : ''}
                    </span>
                    <span className="text-[#30292B] tabular-nums">
                      {pctB}% · {post.stats.votes_b}명
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F6EFE7] overflow-hidden">
                    <div
                      style={{ width: `${pctB}%` }}
                      className="h-full rounded-full bg-[#397565] transition-all duration-300"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#D65D86]">
                      {isComparison ? `A · ${labelA}` : '사자'}{' '}
                      {total > 0 && pctA > pctB ? '(추천 우세)' : ''}
                    </span>
                    <span className="text-[#30292B] tabular-nums">
                      {pctA}% · {post.stats.votes_a}명
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F6EFE7] overflow-hidden">
                    <div
                      style={{ width: `${pctA}%` }}
                      className="h-full rounded-full bg-[#D65D86] transition-all duration-300"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Purchase Decision Card */}
            <section className="bg-white rounded-[20px] p-4 border border-[#F1E8DF] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award size={18} className="text-[#D65D86] shrink-0" />
                  <h3 className="text-[14px] font-extrabold text-[#30292B]">
                    커뮤니티 의견을 참고해 결정해 주세요
                  </h3>
                </div>
              </div>

              {post.userPurchaseRecord && (
                <div className="px-3 py-2 rounded-xl bg-[#F6EFE7] text-xs font-bold text-[#30292B] flex items-center justify-between">
                  <span>
                    현재 기록:{' '}
                    {post.userPurchaseRecord.status === 'purchased'
                      ? '구매 완료'
                      : post.userPurchaseRecord.status === 'skipped'
                        ? '구매 포기 · 절약'
                        : '구매 예정'}
                    {post.userPurchaseRecord.selected_option
                      ? ` (${post.userPurchaseRecord.selected_option} 상품)`
                      : ''}
                  </span>
                  <span className="tabular-nums text-[#397565]">
                    {formatKRW(post.userPurchaseRecord.amount_krw)}
                  </span>
                </div>
              )}

              {isComparison && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDecisionOpt('A')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border truncate ${
                      selectedDecisionOpt === 'A'
                        ? 'bg-[#F8DCE6] border-[#D65D86] text-[#30292B]'
                        : 'bg-[#FFF9F1] border-[#EAE0D5] text-[#6A5C5F]'
                    }`}
                  >
                    A: {labelA} ({formatKRW(post.price_krw)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDecisionOpt('B')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border truncate ${
                      selectedDecisionOpt === 'B'
                        ? 'bg-[#F8DCE6] border-[#D65D86] text-[#30292B]'
                        : 'bg-[#FFF9F1] border-[#EAE0D5] text-[#6A5C5F]'
                    }`}
                  >
                    B: {labelB} ({formatKRW(post.option_b_price_krw ?? post.price_krw)})
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={decisionBusy}
                  onClick={() => handleDecision('purchased')}
                  className="w-full h-12 rounded-2xl bg-[#D65D86] hover:bg-[#C34E76] text-white font-bold text-sm transition-colors disabled:opacity-60"
                >
                  구매 완료했어요
                </button>
                <button
                  type="button"
                  disabled={decisionBusy}
                  onClick={() => handleDecision('skipped')}
                  className="w-full h-12 rounded-2xl bg-[#397565] hover:bg-[#2E6254] text-white font-bold text-sm transition-colors disabled:opacity-60 tabular-nums"
                >
                  구매 포기했어요 · 절약! ({formatKRW(decisionAmount)} 세이브)
                </button>
              </div>
            </section>
          </div>
        </div>

        {/* Comments / Advice Section */}
        <section className="pt-2 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-extrabold text-[#30292B] tabular-nums">
              구매 조언 {comments.length}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCommentFilter('all')}
              className={`h-8 px-3.5 rounded-full text-xs font-bold transition-colors ${
                commentFilter === 'all'
                  ? 'bg-[#D65D86] text-white'
                  : 'bg-white border border-[#EFE6DC] text-[#5E5255]'
              }`}
            >
              전체
            </button>
            <button
              type="button"
              onClick={() => setCommentFilter('A')}
              className={`h-8 px-3.5 rounded-full text-xs font-bold transition-colors ${
                commentFilter === 'A'
                  ? 'bg-[#D65D86] text-white'
                  : 'bg-white border border-[#EFE6DC] text-[#5E5255]'
              }`}
            >
              {isComparison ? 'A 추천' : '사자 의견 (A 추천)'}
            </button>
            <button
              type="button"
              onClick={() => setCommentFilter('B')}
              className={`h-8 px-3.5 rounded-full text-xs font-bold transition-colors ${
                commentFilter === 'B'
                  ? 'bg-[#397565] text-white'
                  : 'bg-white border border-[#EFE6DC] text-[#5E5255]'
              }`}
            >
              {isComparison ? 'B 추천' : '참자 의견 (B 추천)'}
            </button>
          </div>

          {filteredComments.length === 0 ? (
            <div className="bg-white rounded-[20px] p-6 border border-[#F1E8DF] text-center text-xs text-[#8C7B7E]">
              아직 등록된 구매 조언이 없어요. 첫 번째 조언을 남겨보세요!
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredComments.map((comment) => {
                const cAuthor = comment.author?.nickname || '커뮤니티 멤버';
                const isRecA = comment.recommendation === 'A';
                const isRecB = comment.recommendation === 'B';

                return (
                  <div
                    key={comment.id}
                    className="bg-white rounded-[20px] p-4 border border-[#F1E8DF] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar src={comment.author?.avatar_url} name={cAuthor} size="xs" />
                        <span className="text-[13px] font-bold text-[#30292B] truncate">
                          {cAuthor}
                        </span>
                        <span className="text-[11px] text-[#9E8B8E] shrink-0">
                          {formatRelativeTime(comment.created_at)}
                        </span>
                      </div>

                      {isRecA && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F8DCE6] text-[#D65D86] text-[11px] font-bold shrink-0">
                          {isComparison ? 'A 추천' : '사자 추천'}
                        </span>
                      )}
                      {isRecB && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#397565] text-white text-[11px] font-bold shrink-0">
                          {isComparison ? 'B 추천' : '참자 추천'}
                        </span>
                      )}
                    </div>

                    <p className="text-[13px] text-[#30292B] leading-relaxed whitespace-pre-line">
                      {comment.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Fixed Comment Composer Bar */}
      <form
        onSubmit={handleCommentSubmit}
        className="fixed bottom-0 left-0 right-0 md:left-60 z-40 bg-white/95 backdrop-blur-md border-t border-[#EFE6DC] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-[430px] md:max-w-4xl mx-auto px-3.5 py-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCommentRec((prev) => (prev === 'B' ? 'A' : 'B'))}
            className={`h-9 px-3 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
              commentRec === 'B'
                ? 'bg-[#397565] text-white'
                : 'bg-[#D65D86] text-white'
            }`}
            title="추천 선택 전환"
          >
            {isComparison
              ? commentRec === 'A'
                ? 'A 추천'
                : 'B 추천'
              : commentRec === 'A'
                ? '사자'
                : '참자'}
          </button>

          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="구매 조언을 남겨주세요"
            maxLength={300}
            className="flex-1 h-10 px-4 rounded-full bg-[#F6EFE7] text-[13px] text-[#30292B] placeholder:text-[#9E8B8E] focus:outline-none focus:ring-2 focus:ring-[#D65D86]/40"
          />

          <button
            type="submit"
            disabled={submittingComment || !commentText.trim()}
            className="w-10 h-10 rounded-full bg-[#D65D86] hover:bg-[#C34E76] text-white flex items-center justify-center shrink-0 transition-colors disabled:opacity-50"
            aria-label="댓글 등록"
          >
            <Send size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
