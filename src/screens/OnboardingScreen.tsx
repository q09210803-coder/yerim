import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CheckSquare,
  Eye,
  EyeOff,
  Laptop,
  Lamp,
  Lock,
  Mail,
  MessageCircleHeart,
  PiggyBank,
  Scale,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { checkNicknameAvailable, saveProfile, uploadProductImage } from '../services/api';
import { CATEGORIES, type Category, type Profile } from '../types/database';
import { Avatar } from '../components/Avatar';

interface OnboardingScreenProps {
  currentUserId: string | null;
  existingProfile: Profile | null;
  needsProfileCompletion: boolean;
  communityPostCount: number;
  topCategoryLabel: string | null;
  onBrowseGuest: () => void;
  onAuthComplete: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const CATEGORY_ICONS: Record<Category, typeof Shirt> = {
  패션: Shirt,
  뷰티: Sparkles,
  잡화: ShoppingBag,
  전자기기: Laptop,
  생활용품: Lamp,
};

const PENDING_PROFILE_KEY = 'buy_or_not_pending_profile';

export function OnboardingScreen({
  currentUserId,
  existingProfile,
  needsProfileCompletion,
  communityPostCount,
  topCategoryLabel,
  onBrowseGuest,
  onAuthComplete,
  onNotify,
}: OnboardingScreenProps) {
  const [authTab, setAuthTab] = useState<'signup' | 'login'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [nickname, setNickname] = useState(existingProfile?.nickname ?? '');
  const [nicknameStatus, setNicknameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>(
    'idle'
  );
  const [interests, setInterests] = useState<string[]>(
    existingProfile?.interests && existingProfile.interests.length > 0
      ? existingProfile.interests
      : ['패션', '뷰티']
  );
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(
    existingProfile?.avatar_url ?? null
  );

  const [submitting, setSubmitting] = useState(false);
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (needsProfileCompletion) {
      try {
        const raw = localStorage.getItem(PENDING_PROFILE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { nickname?: string; interests?: string[] };
          if (parsed.nickname && !nickname) setNickname(parsed.nickname);
          if (Array.isArray(parsed.interests) && parsed.interests.length > 0) {
            setInterests(parsed.interests);
          }
        }
      } catch {
        // ignore invalid stored draft
      }
    }
  }, [needsProfileCompletion, nickname]);

  const handleToggleInterest = (category: Category) => {
    setInterests((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
  };

  const handleCheckNickname = async () => {
    const trimmed = nickname.trim();
    if (trimmed.length < 2) {
      onNotify('error', '닉네임은 2자 이상 입력해 주세요.');
      return;
    }
    setNicknameStatus('checking');
    try {
      const available = await checkNicknameAvailable(trimmed, currentUserId ?? undefined);
      setNicknameStatus(available ? 'available' : 'taken');
      if (!available) {
        onNotify('error', '이미 사용 중인 닉네임이에요.');
      }
    } catch (err) {
      setNicknameStatus('idle');
      onNotify(
        'error',
        err instanceof Error ? err.message : '닉네임 확인 중 오류가 발생했어요.'
      );
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('error', '이미지 파일만 선택할 수 있어요.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('error', '프로필 이미지는 5MB 이하로 선택해 주세요.');
      return;
    }
    setAvatarFile(file);
    const localUrl = URL.createObjectURL(file);
    setAvatarPreviewUrl(localUrl);
  };

  const handleCompleteProfileOnly = async () => {
    if (!currentUserId) return;
    const trimmedNick = nickname.trim();
    if (trimmedNick.length < 2) {
      onNotify('error', '닉네임을 2자 이상 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const available = await checkNicknameAvailable(trimmedNick, currentUserId);
      if (!available) {
        setNicknameStatus('taken');
        onNotify('error', '이미 사용 중인 닉네임이에요. 다른 닉네임을 입력해 주세요.');
        setSubmitting(false);
        return;
      }

      let finalAvatarUrl = existingProfile?.avatar_url ?? null;
      if (avatarFile) {
        finalAvatarUrl = await uploadProductImage(currentUserId, avatarFile, 'avatar');
      }

      await saveProfile({
        userId: currentUserId,
        nickname: trimmedNick,
        avatar_url: finalAvatarUrl,
        bio: existingProfile?.bio ?? null,
        interests,
      });

      localStorage.removeItem(PENDING_PROFILE_KEY);
      onNotify('success', '프로필 설정이 완료되었어요!');
      await onAuthComplete();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : '프로필 저장 중 오류가 발생했어요.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (needsProfileCompletion && currentUserId) {
      await handleCompleteProfileOnly();
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      onNotify('error', '올바른 이메일 주소를 입력해 주세요.');
      return;
    }
    if (password.length < 6) {
      onNotify('error', '비밀번호는 6자 이상 입력해 주세요.');
      return;
    }

    if (authTab === 'login') {
      setSubmitting(true);
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
        onNotify('success', '로그인되었어요!');
        await onAuthComplete();
      } catch (err) {
        onNotify(
          'error',
          err instanceof Error
            ? err.message === 'Invalid login credentials'
              ? '이메일 또는 비밀번호가 올바르지 않아요.'
              : err.message
            : '로그인에 실패했어요.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Signup flow
    const trimmedNick = nickname.trim();
    if (trimmedNick.length < 2) {
      onNotify('error', '사용할 닉네임을 2자 이상 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const available = await checkNicknameAvailable(trimmedNick);
      if (!available) {
        setNicknameStatus('taken');
        onNotify('error', '이미 사용 중인 닉네임이에요.');
        setSubmitting(false);
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            nickname: trimmedNick,
            interests,
          },
        },
      });

      if (error) throw error;

      if (data.session && data.user) {
        let finalAvatarUrl: string | null = null;
        if (avatarFile) {
          try {
            finalAvatarUrl = await uploadProductImage(data.user.id, avatarFile, 'avatar');
          } catch {
            finalAvatarUrl = null;
          }
        }
        await saveProfile({
          userId: data.user.id,
          nickname: trimmedNick,
          avatar_url: finalAvatarUrl,
          interests,
        });
        localStorage.removeItem(PENDING_PROFILE_KEY);
        onNotify('success', '회원가입이 완료되었어요! 환영합니다.');
        await onAuthComplete();
      } else {
        // Email confirmation required by Supabase Auth
        localStorage.setItem(
          PENDING_PROFILE_KEY,
          JSON.stringify({ nickname: trimmedNick, interests })
        );
        setAwaitingEmailConfirm(true);
        setAuthTab('login');
        onNotify(
          'info',
          '인증 이메일을 발송했어요. 이메일 인증 완료 후 로그인하면 프로필 설정으로 연결됩니다.'
        );
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : '회원가입 처리 중 오류가 발생했어요.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FFF9F1]/95 backdrop-blur-md border-b border-[#EFE6DC]/70">
        <div className="max-w-[430px] md:max-w-4xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[17px] font-extrabold tracking-tight text-[#30292B]">
              BUY OR NOT?
            </span>
            <span className="text-[13px] font-medium text-[#8C7B7E]">· 살까 말까?</span>
          </div>
          <button
            type="button"
            onClick={onBrowseGuest}
            className="text-sm font-semibold text-[#5E5255] hover:text-[#30292B] min-h-[44px] px-2 flex items-center transition-colors whitespace-nowrap"
          >
            둘러보기
          </button>
        </div>
      </header>

      <main className="max-w-[430px] md:max-w-4xl mx-auto px-4 pt-4">
        <div className="md:grid md:grid-cols-12 md:gap-6 md:items-start">
          {/* Left Column: Hero & 3 Features */}
          <div className="md:col-span-5 space-y-3.5">
            {/* Hero Editorial Banner */}
            <section className="relative overflow-hidden rounded-[24px] bg-gradient-to-b from-[#EAE3DC] via-[#B4ABA3] to-[#4A4240] min-h-[228px] p-5 flex flex-col justify-end shadow-sm">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(248,220,230,0.45),transparent_55%)]"
              />
              <div className="relative z-10 space-y-3">
                <div className="inline-flex items-center gap-1.5 bg-[#F8DCE6]/95 text-[#30292B] px-3 py-1.5 rounded-2xl text-[12px] font-semibold leading-snug max-w-full">
                  <Sparkles size={14} className="text-[#D65D86] shrink-0" />
                  <span>
                    {communityPostCount > 0
                      ? `지금 ${communityPostCount}개의 쇼핑 고민이 커뮤니티에서 투표 중이에요`
                      : '커뮤니티 투표로 결제 전 충동구매를 함께 점검해 보세요'}
                  </span>
                </div>
                <h1 className="text-[26px] leading-[1.24] font-extrabold text-white tracking-tight text-balance">
                  당신의 쇼핑 고민,
                  <br />
                  함께 결정해 드립니다.
                </h1>
              </div>
            </section>

            {/* 3-Card Feature Row */}
            <section className="grid grid-cols-3 gap-2.5">
              <div className="bg-white rounded-[20px] p-3 border border-[#F1E8DF] shadow-[0_2px_10px_rgba(48,41,43,0.03)]">
                <div className="w-8 h-8 rounded-xl bg-[#F8DCE6] text-[#D65D86] flex items-center justify-center mb-2">
                  <CheckSquare size={16} strokeWidth={2.2} />
                </div>
                <div className="text-[11px] font-bold text-[#30292B] leading-tight">
                  ① 사자 VS 참자
                </div>
                <div className="text-[11px] font-semibold text-[#5E5255] mt-0.5">실시간 투표</div>
              </div>

              <div className="bg-white rounded-[20px] p-3 border border-[#F1E8DF] shadow-[0_2px_10px_rgba(48,41,43,0.03)]">
                <div className="w-8 h-8 rounded-xl bg-[#F8DCE6] text-[#D65D86] flex items-center justify-center mb-2">
                  <Scale size={16} strokeWidth={2.2} />
                </div>
                <div className="text-[11px] font-bold text-[#30292B] leading-tight">
                  ② A · B 상품
                </div>
                <div className="text-[11px] font-semibold text-[#5E5255] mt-0.5">비교 조언</div>
              </div>

              <div className="bg-white rounded-[20px] p-3 border border-[#F1E8DF] shadow-[0_2px_10px_rgba(48,41,43,0.03)]">
                <div className="w-8 h-8 rounded-xl bg-[#397565] text-white flex items-center justify-center mb-2">
                  <PiggyBank size={16} strokeWidth={2.2} />
                </div>
                <div className="text-[11px] font-bold text-[#30292B] leading-tight">
                  ③ 소비 · 절약
                </div>
                <div className="text-[11px] font-semibold text-[#5E5255] mt-0.5">자동 리포트</div>
              </div>
            </section>
          </div>

          {/* Right Column: Auth & Profile Form */}
          <form onSubmit={handleSubmit} className="md:col-span-7 mt-4 md:mt-0 space-y-4">
            {awaitingEmailConfirm && (
              <div className="rounded-[20px] bg-[#F8DCE6] border border-[#D65D86]/30 p-4 text-sm text-[#30292B]">
                <p className="font-bold">이메일 인증을 완료해 주세요</p>
                <p className="text-xs text-[#5E5255] mt-1 leading-relaxed">
                  입력하신 이메일로 인증 링크를 보냈어요. 인증을 완료한 뒤 아래 로그인 탭에서
                  로그인하시면 프로필 설정으로 바로 이동합니다.
                </p>
              </div>
            )}

            {needsProfileCompletion ? (
              <div className="rounded-[20px] bg-[#397565] text-white p-4 text-sm">
                <p className="font-bold">이메일 인증이 확인되었어요!</p>
                <p className="text-xs text-white/90 mt-1">
                  닉네임과 관심 카테고리를 저장하면 바로 커뮤니티를 이용할 수 있습니다.
                </p>
              </div>
            ) : (
              /* Auth Card */
              <section className="bg-white rounded-[24px] p-4 border border-[#F1E8DF] shadow-[0_2px_12px_rgba(48,41,43,0.04)] space-y-4">
                <div className="grid grid-cols-2 bg-[#F6EFE7] p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setAuthTab('signup')}
                    className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                      authTab === 'signup'
                        ? 'bg-white text-[#30292B] shadow-xs'
                        : 'text-[#8C7B7E] hover:text-[#30292B]'
                    }`}
                  >
                    회원가입
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthTab('login')}
                    className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                      authTab === 'login'
                        ? 'bg-white text-[#30292B] shadow-xs'
                        : 'text-[#8C7B7E] hover:text-[#30292B]'
                    }`}
                  >
                    로그인
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-bold text-[#30292B] mb-1.5"
                    >
                      이메일
                    </label>
                    <div className="relative flex items-center">
                      <Mail size={17} className="absolute left-3.5 text-[#9E8B8E]" />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="minji.shop@naver.com"
                        className="w-full h-12 pl-10 pr-4 rounded-2xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-bold text-[#30292B] mb-1.5"
                    >
                      비밀번호
                    </label>
                    <div className="relative flex items-center">
                      <Lock size={17} className="absolute left-3.5 text-[#9E8B8E]" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="6자 이상 입력해 주세요"
                        className="w-full h-12 pl-10 pr-11 rounded-2xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-[#8C7B7E] hover:text-[#30292B]"
                        aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-[#6E6063] pt-0.5">
                  <ShieldCheck size={15} className="text-[#397565] shrink-0" />
                  <span>스팸 메일은 보내지 않으며 언제든 탈퇴할 수 있어요</span>
                </div>
              </section>
            )}

            {/* Profile & Interests Card (Visible in signup or profile completion step) */}
            {(authTab === 'signup' || needsProfileCompletion) && (
              <section className="bg-white rounded-[24px] p-4 border border-[#F1E8DF] shadow-[0_2px_12px_rgba(48,41,43,0.04)] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-extrabold text-[#30292B]">
                    프로필 & 관심 카테고리
                  </h2>
                  <span className="text-xs font-medium text-[#8C7B7E]">
                    {needsProfileCompletion ? '필수 프로필 입력' : '가입 시 함께 저장'}
                  </span>
                </div>

                {/* Profile Avatar Picker */}
                <div>
                  <span className="block text-xs font-bold text-[#30292B] mb-2">
                    프로필 아바타 선택
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="relative group"
                      aria-label="프로필 이미지 업로드"
                    >
                      <Avatar src={avatarPreviewUrl} name={nickname || '나'} size="lg" ring />
                      <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#D65D86] text-white flex items-center justify-center shadow-sm">
                        <Camera size={12} />
                      </span>
                    </button>
                    <div className="text-xs text-[#7D6C70] leading-relaxed">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="font-semibold text-[#D65D86] hover:underline"
                      >
                        사진 업로드하기
                      </button>
                      <p className="mt-0.5">선택하지 않으면 기본 프로필로 시작해요</p>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </div>
                </div>

                {/* Nickname + Duplicate Check */}
                <div>
                  <label
                    htmlFor="profile-nickname"
                    className="block text-xs font-bold text-[#30292B] mb-1.5"
                  >
                    닉네임
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="profile-nickname"
                      type="text"
                      maxLength={20}
                      value={nickname}
                      onChange={(e) => {
                        setNickname(e.target.value);
                        setNicknameStatus('idle');
                      }}
                      placeholder="민지_데일리"
                      className="flex-1 h-11 px-3.5 rounded-2xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86]"
                    />
                    <button
                      type="button"
                      onClick={handleCheckNickname}
                      disabled={nicknameStatus === 'checking'}
                      className="px-4 h-11 rounded-2xl bg-[#F8DCE6] hover:bg-[#F3CBD9] text-[#30292B] text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-60"
                    >
                      {nicknameStatus === 'checking' ? '확인 중...' : '중복확인'}
                    </button>
                  </div>
                  {nicknameStatus === 'available' && (
                    <p className="mt-1.5 text-xs font-semibold text-[#397565]">
                      사용 가능한 닉네임이에요!
                    </p>
                  )}
                  {nicknameStatus === 'taken' && (
                    <p className="mt-1.5 text-xs font-semibold text-[#D65D86]">
                      이미 사용 중인 닉네임이에요.
                    </p>
                  )}
                </div>

                {/* Interests Grid */}
                <div>
                  <span className="block text-xs font-bold text-[#30292B] mb-2">
                    관심 카테고리 (복수 선택 가능)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {CATEGORIES.map((category) => {
                      const Icon = CATEGORY_ICONS[category];
                      const selected = interests.includes(category);
                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() => handleToggleInterest(category)}
                          className={`min-h-[68px] rounded-2xl border flex flex-col items-center justify-center gap-1.5 px-2 py-2 transition-all ${
                            selected
                              ? 'bg-[#F8DCE6] border-[#D65D86] text-[#30292B]'
                              : 'bg-white border-[#EFE6DC] text-[#5E5255] hover:border-[#D8C9C0]'
                          }`}
                        >
                          <Icon
                            size={18}
                            className={selected ? 'text-[#30292B]' : 'text-[#8C7B7E]'}
                          />
                          <span className="text-xs font-bold whitespace-nowrap">{category}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Community Insight Tip */}
                <div className="rounded-2xl bg-[#F6EFE7] p-3.5 flex items-start gap-2.5 text-xs text-[#4E4447] leading-relaxed">
                  <MessageCircleHeart size={16} className="text-[#D65D86] shrink-0 mt-0.5" />
                  <span>
                    {topCategoryLabel
                      ? `지금 커뮤니티에서 가장 고민이 많이 올라오는 카테고리는 ${topCategoryLabel}이에요 — 사소한 고민도 편하게 물어보세요`
                      : '관심 카테고리를 선택해 두면 취향에 맞는 쇼핑 고민을 더 빠르게 둘러볼 수 있어요'}
                  </span>
                </div>
              </section>
            )}

            {/* Primary CTA */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-[54px] rounded-[20px] bg-[#D65D86] hover:bg-[#C34E76] active:scale-[0.99] text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-60"
            >
              <span>
                {submitting
                  ? '처리 중...'
                  : needsProfileCompletion
                    ? '프로필 저장하고 시작하기'
                    : authTab === 'login'
                      ? '로그인하고 시작하기'
                      : '살까 말까 시작하기'}
              </span>
              <ArrowRight size={18} />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
