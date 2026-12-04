import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  LogIn,
  LogOut,
  PiggyBank,
  Settings,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  type Category,
  type EnrichedPost,
  type MonthlyStatistic,
  type Profile,
  type PurchaseRecord,
  type Vote,
} from '../types/database';
import {
  checkNicknameAvailable,
  saveProfile,
  uploadProductImage,
} from '../services/api';
import {
  formatCountdown,
  formatKRW,
  formatShortDate,
} from '../utils/format';
import { Avatar } from '../components/Avatar';
import { ProductImage } from '../components/ProductImage';

interface MyPageScreenProps {
  currentUserId: string | null;
  userEmail: string | null;
  profile: Profile | null;
  posts: EnrichedPost[];
  monthlyStats: MonthlyStatistic[];
  userPurchaseRecords: PurchaseRecord[];
  userVotes: Vote[];
  nowMs: number;
  onSelectPost: (postId: string) => void;
  onOpenAuth: () => void;
  onLogout: () => Promise<void>;
  onProfileUpdated: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

function getMonthKeyFromOffset(baseYear: number, baseMonthIndex: number, offset: number): {
  year: number;
  monthIndex: number;
  key: string;
  shortLabel: string;
} {
  const d = new Date(baseYear, baseMonthIndex + offset, 1);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  return {
    year: y,
    monthIndex: d.getMonth(),
    key: `${y}-${String(m).padStart(2, '0')}`,
    shortLabel: `${m}월`,
  };
}

export function MyPageScreen({
  currentUserId,
  userEmail,
  profile,
  posts,
  monthlyStats,
  userPurchaseRecords,
  userVotes,
  nowMs,
  onSelectPost,
  onOpenAuth,
  onLogout,
  onProfileUpdated,
  onNotify,
}: MyPageScreenProps) {
  const nowDate = new Date();
  const [selectedYear, setSelectedYear] = useState(nowDate.getFullYear());
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(nowDate.getMonth());
  const [activeTab, setActiveTab] = useState<'my_posts' | 'my_votes' | 'my_records'>('my_posts');
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editNickname, setEditNickname] = useState(profile?.nickname ?? '');
  const [editBio, setEditBio] = useState(profile?.bio ?? '');
  const [editInterests, setEditInterests] = useState<string[]>(profile?.interests ?? []);
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(
    profile?.avatar_url ?? null
  );
  const [nickCheckStatus, setNickCheckStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');
  const [savingProfile, setSavingProfile] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const selectedMonthKey = `${selectedYear}-${String(selectedMonthIdx + 1).padStart(2, '0')}`;

  const statsMap = useMemo(() => {
    const map = new Map<string, MonthlyStatistic>();
    for (const row of monthlyStats) {
      map.set(row.month, row);
    }
    return map;
  }, [monthlyStats]);

  const currentMonthStat = statsMap.get(selectedMonthKey) ?? {
    user_id: currentUserId ?? '',
    month: selectedMonthKey,
    total_spent: 0,
    total_saved: 0,
    purchased_count: 0,
    skipped_count: 0,
  };

  const totalDecided = currentMonthStat.purchased_count + currentMonthStat.skipped_count;
  const defenseRate =
    totalDecided > 0 ? Math.round((currentMonthStat.skipped_count / totalDecided) * 100) : 0;

  // Last 6 months ending at selected month
  const sixMonthSeries = useMemo(() => {
    const items = [];
    for (let offset = -5; offset <= 0; offset++) {
      const m = getMonthKeyFromOffset(selectedYear, selectedMonthIdx, offset);
      const stat = statsMap.get(m.key);
      items.push({
        ...m,
        spent: stat?.total_spent ?? 0,
        saved: stat?.total_saved ?? 0,
      });
    }
    return items;
  }, [selectedYear, selectedMonthIdx, statsMap]);

  const maxChartAmount = useMemo(() => {
    let maxVal = 0;
    for (const item of sixMonthSeries) {
      if (item.spent > maxVal) maxVal = item.spent;
      if (item.saved > maxVal) maxVal = item.saved;
    }
    return maxVal;
  }, [sixMonthSeries]);

  const activeChartTooltip = useMemo(() => {
    const targetKey = hoveredMonthKey ?? selectedMonthKey;
    return sixMonthSeries.find((m) => m.key === targetKey) ?? sixMonthSeries[sixMonthSeries.length - 1];
  }, [hoveredMonthKey, selectedMonthKey, sixMonthSeries]);

  const postMap = useMemo(() => {
    const map = new Map<string, EnrichedPost>();
    for (const p of posts) map.set(p.id, p);
    return map;
  }, [posts]);

  const myPosts = useMemo(() => {
    if (!currentUserId) return [];
    return posts.filter((p) => p.user_id === currentUserId);
  }, [posts, currentUserId]);

  const myVotedItems = useMemo(() => {
    return userVotes
      .map((vote) => ({
        vote,
        post: postMap.get(vote.post_id) ?? null,
      }))
      .filter((item): item is { vote: Vote; post: EnrichedPost } => Boolean(item.post));
  }, [userVotes, postMap]);

  const myRecordItems = useMemo(() => {
    return userPurchaseRecords
      .map((record) => ({
        record,
        post: postMap.get(record.post_id) ?? null,
      }))
      .filter((item): item is { record: PurchaseRecord; post: EnrichedPost } => Boolean(item.post));
  }, [userPurchaseRecords, postMap]);

  const handlePrevMonth = () => {
    const prev = getMonthKeyFromOffset(selectedYear, selectedMonthIdx, -1);
    setSelectedYear(prev.year);
    setSelectedMonthIdx(prev.monthIndex);
    setHoveredMonthKey(null);
  };

  const handleNextMonth = () => {
    const next = getMonthKeyFromOffset(selectedYear, selectedMonthIdx, 1);
    setSelectedYear(next.year);
    setSelectedMonthIdx(next.monthIndex);
    setHoveredMonthKey(null);
  };

  const openEditProfile = () => {
    setEditNickname(profile?.nickname ?? '');
    setEditBio(profile?.bio ?? '');
    setEditInterests(profile?.interests ?? []);
    setEditAvatarFile(null);
    setEditAvatarPreview(profile?.avatar_url ?? null);
    setNickCheckStatus('idle');
    setEditProfileOpen(true);
  };

  const handleCheckEditNickname = async () => {
    const trimmed = editNickname.trim();
    if (trimmed.length < 2) {
      onNotify('error', '닉네임은 2자 이상 입력해 주세요.');
      return;
    }
    setNickCheckStatus('checking');
    try {
      const ok = await checkNicknameAvailable(trimmed, currentUserId ?? undefined);
      setNickCheckStatus(ok ? 'available' : 'taken');
    } catch {
      setNickCheckStatus('idle');
      onNotify('error', '닉네임 확인 중 오류가 발생했어요.');
    }
  };

  const handleSaveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) return;
    const trimmed = editNickname.trim();
    if (trimmed.length < 2) {
      onNotify('error', '닉네임은 2자 이상 입력해 주세요.');
      return;
    }

    setSavingProfile(true);
    try {
      const ok = await checkNicknameAvailable(trimmed, currentUserId);
      if (!ok) {
        setNickCheckStatus('taken');
        onNotify('error', '이미 사용 중인 닉네임이에요.');
        setSavingProfile(false);
        return;
      }

      let avatarUrl = profile?.avatar_url ?? null;
      if (editAvatarFile) {
        avatarUrl = await uploadProductImage(currentUserId, editAvatarFile, 'avatar');
      }

      await saveProfile({
        userId: currentUserId,
        nickname: trimmed,
        avatar_url: avatarUrl,
        bio: editBio.trim() || null,
        interests: editInterests,
      });

      setEditProfileOpen(false);
      onNotify('success', '프로필이 수정되었어요.');
      await onProfileUpdated();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : '프로필 수정 중 오류가 발생했어요.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] pb-24 md:pb-12">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#FFF9F1]/95 backdrop-blur-md border-b border-[#EFE6DC]/70">
        <div className="max-w-[430px] md:max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
          <h1 className="text-[19px] font-extrabold text-[#30292B]">마이페이지</h1>
          {currentUserId && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="w-10 h-10 rounded-full bg-white border border-[#EFE6DC] flex items-center justify-center text-[#30292B] hover:border-[#D65D86]"
              aria-label="설정"
            >
              <Settings size={18} />
            </button>
          )}
        </div>
      </header>

      <main className="max-w-[430px] md:max-w-4xl mx-auto px-4 pt-4 space-y-4">
        {!currentUserId ? (
          <div className="bg-white rounded-[24px] p-8 border border-[#F1E8DF] text-center space-y-3">
            <h2 className="text-base font-extrabold text-[#30292B]">
              로그인하고 소비·절약 리포트를 확인해 보세요
            </h2>
            <p className="text-xs text-[#7D6C70] leading-relaxed">
              내가 올린 고민, 참여한 투표, 그리고 커뮤니티 덕분에 아낀 금액까지 한눈에 모아볼 수
              있어요.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl bg-[#D65D86] text-white text-xs font-bold"
            >
              <LogIn size={15} />
              <span>로그인 / 회원가입</span>
            </button>
          </div>
        ) : (
          <>
            {/* Profile Card */}
            <section className="bg-white rounded-[24px] p-4 border border-[#F1E8DF] shadow-[0_2px_12px_rgba(48,41,43,0.03)] space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={profile?.avatar_url}
                    name={profile?.nickname || '사용자'}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="text-[17px] font-extrabold text-[#30292B] truncate">
                      @{profile?.nickname || '닉네임_미설정'}
                    </div>
                    <p className="text-xs text-[#7D6C70] truncate mt-0.5">
                      {profile?.bio || '결제 전 하루만 더 고민하는 합리적인 소비 기록'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={openEditProfile}
                  className="h-9 px-3.5 rounded-full bg-white border border-[#EAE0D5] hover:border-[#D65D86] text-xs font-bold text-[#30292B] whitespace-nowrap shrink-0"
                >
                  프로필 수정
                </button>
              </div>

              {profile?.interests && profile.interests.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {profile.interests.map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-full bg-[#F8DCE6] text-[#D65D86] text-xs font-bold"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Monthly Spending & Savings Card */}
            <section className="bg-white rounded-[24px] p-4 border border-[#F1E8DF] shadow-[0_2px_12px_rgba(48,41,43,0.03)] space-y-4">
              {/* Month Switcher */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="w-9 h-9 rounded-full bg-[#F6EFE7] hover:bg-[#EFE6DC] flex items-center justify-center text-[#30292B]"
                  aria-label="이전 달"
                >
                  <ChevronLeft size={18} />
                </button>
                <h2 className="text-[16px] font-extrabold text-[#30292B] tabular-nums">
                  {selectedYear}년 {selectedMonthIdx + 1}월
                </h2>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="w-9 h-9 rounded-full bg-[#F6EFE7] hover:bg-[#EFE6DC] flex items-center justify-center text-[#30292B]"
                  aria-label="다음 달"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              {/* 2 Summary Stat Boxes */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#FFF9F1] border border-[#F1E8DF] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5E5255]">
                    <Wallet size={14} className="text-[#30292B]" />
                    <span>이번 달 구매 금액</span>
                  </div>
                  <div className="text-[20px] font-extrabold text-[#30292B] tabular-nums">
                    {formatKRW(currentMonthStat.total_spent)}
                  </div>
                  <div className="text-[11px] font-semibold text-[#8C7B7E] tabular-nums">
                    구매 완료 {currentMonthStat.purchased_count}건
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FDF0F4] border border-[#F8DCE6] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5E5255]">
                    <PiggyBank size={14} className="text-[#D65D86]" />
                    <span>이번 달 절약 금액</span>
                  </div>
                  <div className="text-[20px] font-extrabold text-[#397565] tabular-nums">
                    {formatKRW(currentMonthStat.total_saved)}
                  </div>
                  <div className="text-[11px] font-semibold text-[#5E5255] tabular-nums">
                    구매 포기 {currentMonthStat.skipped_count}건
                  </div>
                </div>
              </div>

              {/* Impulse Defense Rate Banner */}
              <div className="rounded-2xl bg-[#F6EFE7] px-3.5 py-3 flex items-center gap-2.5 text-xs font-bold text-[#30292B]">
                <ShieldCheck size={18} className="text-[#397565] shrink-0" />
                <span className="leading-relaxed tabular-nums">
                  {totalDecided > 0
                    ? `충동구매 방어율 ${defenseRate}%! 커뮤니티 덕분에 ${formatKRW(
                        currentMonthStat.total_saved
                      )}을 아꼈어요`
                    : `충동구매 방어율 0% · 구매 또는 포기 결정을 기록하면 절약 금액이 집계됩니다`}
                </span>
              </div>

              {/* 6-Month Bar Chart */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-extrabold text-[#30292B]">
                    최근 6개월 소비·절약 추이
                  </span>
                  <div className="flex items-center gap-3 text-[11px] font-bold text-[#5E5255]">
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#30292B]" />
                      구매
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#D65D86]" />
                      절약
                    </span>
                  </div>
                </div>

                {/* Selected / Hovered Month Values */}
                <div className="text-[11px] font-semibold text-[#6A5C5F] bg-[#FFF9F1] rounded-xl px-3 py-1.5 flex items-center justify-between tabular-nums">
                  <span>{activeChartTooltip.shortLabel} 내역</span>
                  <span>
                    구매 {formatKRW(activeChartTooltip.spent)} · 절약{' '}
                    {formatKRW(activeChartTooltip.saved)}
                  </span>
                </div>

                <div className="grid grid-cols-6 gap-2 items-end h-32 pt-3 border-b border-[#EFE6DC] pb-1">
                  {sixMonthSeries.map((item) => {
                    const spentPct =
                      maxChartAmount > 0 ? Math.round((item.spent / maxChartAmount) * 100) : 0;
                    const savedPct =
                      maxChartAmount > 0 ? Math.round((item.saved / maxChartAmount) * 100) : 0;
                    const isSelected = item.key === selectedMonthKey;

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setHoveredMonthKey(item.key)}
                        className="flex flex-col items-center justify-end h-full group focus:outline-none"
                      >
                        <div className="flex items-end justify-center gap-1.5 w-full h-20">
                          <div
                            style={{
                              height: item.spent > 0 ? `${Math.max(12, spentPct)}%` : '4px',
                            }}
                            className={`w-3 rounded-t-full transition-all ${
                              item.spent > 0 ? 'bg-[#30292B]' : 'bg-[#EAE0D5]'
                            }`}
                          />
                          <div
                            style={{
                              height: item.saved > 0 ? `${Math.max(12, savedPct)}%` : '4px',
                            }}
                            className={`w-3 rounded-t-full transition-all ${
                              item.saved > 0 ? 'bg-[#D65D86]' : 'bg-[#F8DCE6]'
                            }`}
                          />
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] tabular-nums ${
                            isSelected
                              ? 'font-extrabold text-[#30292B]'
                              : 'font-medium text-[#8C7B7E]'
                          }`}
                        >
                          {item.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Activity Tabs */}
            <section className="space-y-3">
              <div className="grid grid-cols-3 border-b border-[#EFE6DC]">
                <button
                  type="button"
                  onClick={() => setActiveTab('my_posts')}
                  className={`py-3 text-[13px] font-bold border-b-2 transition-colors tabular-nums ${
                    activeTab === 'my_posts'
                      ? 'border-[#D65D86] text-[#30292B]'
                      : 'border-transparent text-[#8C7B7E]'
                  }`}
                >
                  내 고민 {myPosts.length}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('my_votes')}
                  className={`py-3 text-[13px] font-bold border-b-2 transition-colors tabular-nums ${
                    activeTab === 'my_votes'
                      ? 'border-[#D65D86] text-[#30292B]'
                      : 'border-transparent text-[#8C7B7E]'
                  }`}
                >
                  참여 투표 {myVotedItems.length}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('my_records')}
                  className={`py-3 text-[13px] font-bold border-b-2 transition-colors tabular-nums ${
                    activeTab === 'my_records'
                      ? 'border-[#D65D86] text-[#30292B]'
                      : 'border-transparent text-[#8C7B7E]'
                  }`}
                >
                  결정 기록 {myRecordItems.length}
                </button>
              </div>

              {/* Tab 1: My Posts */}
              {activeTab === 'my_posts' && (
                <div className="space-y-2.5">
                  {myPosts.length === 0 ? (
                    <div className="bg-white rounded-[20px] p-6 border border-[#F1E8DF] text-center text-xs text-[#8C7B7E]">
                      아직 올린 구매 고민이 없어요.
                    </div>
                  ) : (
                    myPosts.map((post) => {
                      const record = post.userPurchaseRecord;
                      const cd = formatCountdown(post.deadline, nowMs);

                      let statusText = cd.expired ? '투표 마감 · 결정 대기' : '투표 진행 중';
                      let statusClass = cd.expired
                        ? 'bg-[#F8DCE6] text-[#D65D86]'
                        : 'bg-[#F6EFE7] text-[#5E5255]';

                      if (record?.status === 'purchased') {
                        statusText = '구매 완료';
                        statusClass = 'bg-[#D65D86] text-white';
                      } else if (record?.status === 'skipped') {
                        statusText = '구매 포기';
                        statusClass = 'bg-[#397565] text-white';
                      }

                      return (
                        <article
                          key={post.id}
                          onClick={() => onSelectPost(post.id)}
                          className="bg-white rounded-[20px] p-3 border border-[#F1E8DF] flex items-center gap-3 cursor-pointer hover:border-[#D65D86]/50 transition-colors"
                        >
                          <ProductImage
                            src={post.image_urls?.[0] ?? null}
                            alt={post.title}
                            className="w-16 h-16 rounded-2xl object-cover shrink-0"
                            iconSize={18}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[14px] font-extrabold text-[#30292B] truncate">
                                {post.title}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusClass}`}
                              >
                                {statusText}
                              </span>
                            </div>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className="text-[14px] font-extrabold text-[#30292B] tabular-nums">
                                {formatKRW(post.price_krw)}
                              </span>
                              <span className="text-[11px] font-medium text-[#8C7B7E] tabular-nums">
                                {formatShortDate(post.created_at)}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab 2: My Votes */}
              {activeTab === 'my_votes' && (
                <div className="space-y-2.5">
                  {myVotedItems.length === 0 ? (
                    <div className="bg-white rounded-[20px] p-6 border border-[#F1E8DF] text-center text-xs text-[#8C7B7E]">
                      아직 참여한 투표가 없어요. 피드에서 투표에 참여해 보세요!
                    </div>
                  ) : (
                    myVotedItems.map(({ vote, post }) => {
                      const isComparison = post.poll_type === 'comparison';
                      const choiceText = isComparison
                        ? `${vote.choice} 선택`
                        : vote.choice === 'A'
                          ? '사자 선택'
                          : '참자 선택';
                      const choiceClass =
                        !isComparison && vote.choice === 'B'
                          ? 'bg-[#397565] text-white'
                          : 'bg-[#F8DCE6] text-[#D65D86]';

                      return (
                        <article
                          key={vote.id}
                          onClick={() => onSelectPost(post.id)}
                          className="bg-white rounded-[20px] p-3 border border-[#F1E8DF] flex items-center gap-3 cursor-pointer hover:border-[#D65D86]/50 transition-colors"
                        >
                          <ProductImage
                            src={post.image_urls?.[0] ?? null}
                            alt={post.title}
                            className="w-16 h-16 rounded-2xl object-cover shrink-0"
                            iconSize={18}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[14px] font-extrabold text-[#30292B] truncate">
                                {post.title}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${choiceClass}`}
                              >
                                {choiceText}
                              </span>
                            </div>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className="text-[14px] font-extrabold text-[#30292B] tabular-nums">
                                {formatKRW(post.price_krw)}
                              </span>
                              <span className="text-[11px] font-medium text-[#8C7B7E] tabular-nums">
                                {formatShortDate(vote.created_at)}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab 3: Decision Records */}
              {activeTab === 'my_records' && (
                <div className="space-y-2.5">
                  {myRecordItems.length === 0 ? (
                    <div className="bg-white rounded-[20px] p-6 border border-[#F1E8DF] text-center text-xs text-[#8C7B7E]">
                      아직 기록된 구매 결정이 없어요.
                    </div>
                  ) : (
                    myRecordItems.map(({ record, post }) => {
                      const statusText =
                        record.status === 'purchased'
                          ? '구매 완료'
                          : record.status === 'skipped'
                            ? '구매 포기'
                            : '구매 예정';
                      const statusClass =
                        record.status === 'purchased'
                          ? 'bg-[#D65D86] text-white'
                          : record.status === 'skipped'
                            ? 'bg-[#397565] text-white'
                            : 'bg-[#F8DCE6] text-[#30292B]';

                      return (
                        <article
                          key={record.id}
                          onClick={() => onSelectPost(post.id)}
                          className="bg-white rounded-[20px] p-3 border border-[#F1E8DF] flex items-center gap-3 cursor-pointer hover:border-[#D65D86]/50 transition-colors"
                        >
                          <ProductImage
                            src={post.image_urls?.[0] ?? null}
                            alt={post.title}
                            className="w-16 h-16 rounded-2xl object-cover shrink-0"
                            iconSize={18}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[14px] font-extrabold text-[#30292B] truncate">
                                {post.title}
                                {record.selected_option ? ` (${record.selected_option})` : ''}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusClass}`}
                              >
                                {statusText}
                              </span>
                            </div>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className="text-[14px] font-extrabold text-[#30292B] tabular-nums">
                                {formatKRW(record.amount_krw)}
                              </span>
                              <span className="text-[11px] font-medium text-[#8C7B7E] tabular-nums">
                                {formatShortDate(record.decided_at || record.created_at)}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Settings Drawer Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 bg-[#30292B]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-[24px] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#30292B]">계정 설정</h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#F6EFE7] flex items-center justify-center"
                aria-label="설정 닫기"
              >
                <X size={18} />
              </button>
            </div>

            {userEmail && (
              <div className="rounded-2xl bg-[#FFF9F1] border border-[#EFE6DC] p-3.5">
                <div className="text-[11px] font-semibold text-[#8C7B7E]">로그인된 이메일</div>
                <div className="text-sm font-bold text-[#30292B] mt-0.5 break-all">{userEmail}</div>
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  openEditProfile();
                }}
                className="w-full h-11 rounded-2xl bg-[#F6EFE7] hover:bg-[#EFE6DC] text-sm font-bold text-[#30292B]"
              >
                프로필 수정하기
              </button>

              <button
                type="button"
                onClick={async () => {
                  setSettingsOpen(false);
                  await onLogout();
                }}
                className="w-full h-11 rounded-2xl bg-[#30292B] hover:bg-[#1E1A1B] text-sm font-bold text-white flex items-center justify-center gap-2"
              >
                <LogOut size={16} />
                <span>로그아웃</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Edit Modal */}
      {editProfileOpen && (
        <div className="fixed inset-0 z-50 bg-[#30292B]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleSaveProfileEdit}
            className="w-full max-w-md bg-white rounded-[24px] p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#30292B]">프로필 수정</h3>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#F6EFE7] flex items-center justify-center"
                aria-label="프로필 수정 닫기"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="relative"
              >
                <Avatar src={editAvatarPreview} name={editNickname || '나'} size="lg" ring />
                <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#D65D86] text-white flex items-center justify-center">
                  <Camera size={12} />
                </span>
              </button>
              <div className="text-xs text-[#7D6C70]">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="font-bold text-[#D65D86]"
                >
                  프로필 사진 변경
                </button>
                <p className="mt-0.5">JPG, PNG 등 이미지 파일 (5MB 이하)</p>
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setEditAvatarFile(file);
                  setEditAvatarPreview(URL.createObjectURL(file));
                }}
                className="hidden"
              />
            </div>

            <div>
              <label
                htmlFor="edit-nickname"
                className="block text-xs font-bold text-[#30292B] mb-1.5"
              >
                닉네임
              </label>
              <div className="flex gap-2">
                <input
                  id="edit-nickname"
                  type="text"
                  maxLength={20}
                  required
                  value={editNickname}
                  onChange={(e) => {
                    setEditNickname(e.target.value);
                    setNickCheckStatus('idle');
                  }}
                  className="flex-1 h-11 px-3.5 rounded-2xl border border-[#EAE0D5] text-sm focus:outline-none focus:border-[#D65D86]"
                />
                <button
                  type="button"
                  onClick={handleCheckEditNickname}
                  className="px-3.5 h-11 rounded-2xl bg-[#F8DCE6] text-xs font-bold text-[#30292B] whitespace-nowrap"
                >
                  {nickCheckStatus === 'checking' ? '확인 중...' : '중복확인'}
                </button>
              </div>
              {nickCheckStatus === 'available' && (
                <p className="mt-1 text-xs font-semibold text-[#397565]">
                  사용 가능한 닉네임이에요!
                </p>
              )}
              {nickCheckStatus === 'taken' && (
                <p className="mt-1 text-xs font-semibold text-[#D65D86]">
                  이미 사용 중인 닉네임이에요.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="edit-bio" className="block text-xs font-bold text-[#30292B] mb-1.5">
                자기소개
              </label>
              <input
                id="edit-bio"
                type="text"
                maxLength={60}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                placeholder="결제 전 하루만 더 고민하는 합리적 소비자"
                className="w-full h-11 px-3.5 rounded-2xl border border-[#EAE0D5] text-sm focus:outline-none focus:border-[#D65D86]"
              />
            </div>

            <div>
              <span className="block text-xs font-bold text-[#30292B] mb-2">관심 카테고리</span>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat: Category) => {
                  const selected = editInterests.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setEditInterests((prev) =>
                          prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                        )
                      }
                      className={`h-9 px-3.5 rounded-full text-xs font-bold transition-colors ${
                        selected
                          ? 'bg-[#D65D86] text-white'
                          : 'bg-[#F6EFE7] text-[#5E5255]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full h-12 rounded-2xl bg-[#D65D86] hover:bg-[#C34E76] text-white text-sm font-bold disabled:opacity-60"
            >
              {savingProfile ? '저장 중...' : '저장하기'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
