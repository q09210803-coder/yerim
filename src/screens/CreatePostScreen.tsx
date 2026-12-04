import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Link2, Sparkles, Trash2, CalendarClock, X } from 'lucide-react';
import { createPost, updatePost, uploadProductImage } from '../services/api';
import {
  CATEGORIES,
  type Category,
  type EnrichedPost,
  type PollType,
} from '../types/database';
import { formatDeadlineKorean, sanitizeHttpUrl } from '../utils/format';
import { ProductImage } from '../components/ProductImage';

interface CreatePostScreenProps {
  currentUserId: string | null;
  editingPost: EnrichedPost | null;
  onRequireAuth: () => void;
  onCancel: () => void;
  onSuccess: (createdOrUpdatedId: string, isEdit: boolean) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type DurationPreset = '6h' | '24h' | '3d' | '7d' | 'custom';

const DRAFT_STORAGE_KEY = 'buy_or_not_create_post_draft_v1';

interface PostDraft {
  pollType: PollType;
  category: Category;
  title: string;
  priceText: string;
  optionBTitle: string;
  optionBPriceText: string;
  optionBImageUrl: string | null;
  productUrl: string;
  description: string;
  imageUrls: string[];
  durationPreset: DurationPreset;
  customDeadline: string;
}

function getDefaultCustomDatetime(): string {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function CreatePostScreen({
  currentUserId,
  editingPost,
  onRequireAuth,
  onCancel,
  onSuccess,
  onNotify,
}: CreatePostScreenProps) {
  const isEdit = Boolean(editingPost);

  const [pollType, setPollType] = useState<PollType>(editingPost?.poll_type ?? 'buy_or_not');
  const [category, setCategory] = useState<Category>(
    (editingPost?.category as Category) ?? '패션'
  );
  const [title, setTitle] = useState(editingPost?.title ?? '');
  const [priceText, setPriceText] = useState(
    editingPost ? editingPost.price_krw.toLocaleString('ko-KR') : ''
  );
  const [optionBTitle, setOptionBTitle] = useState(editingPost?.option_b ?? '');
  const [optionBPriceText, setOptionBPriceText] = useState(
    editingPost?.option_b_price_krw ? editingPost.option_b_price_krw.toLocaleString('ko-KR') : ''
  );
  const [optionBImageUrl, setOptionBImageUrl] = useState<string | null>(
    editingPost?.option_b_image_url ?? null
  );
  const [productUrl, setProductUrl] = useState(editingPost?.product_url ?? '');
  const [description, setDescription] = useState(editingPost?.description ?? '');
  const [imageUrls, setImageUrls] = useState<string[]>(editingPost?.image_urls ?? []);
  const [durationPreset, setDurationPreset] = useState<DurationPreset>(
    editingPost ? 'custom' : '24h'
  );
  const [customDeadline, setCustomDeadline] = useState<string>(
    editingPost
      ? (() => {
          const d = new Date(editingPost.deadline);
          if (Number.isNaN(d.getTime())) return getDefaultCustomDatetime();
          const pad = (n: number) => String(n).padStart(2, '0');
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
            d.getHours()
          )}:${pad(d.getMinutes())}`;
        })()
      : getDefaultCustomDatetime()
  );

  const [uploading, setUploading] = useState(false);
  const [uploadingB, setUploadingB] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputBRef = useRef<HTMLInputElement | null>(null);

  // Load saved draft if creating new post
  useEffect(() => {
    if (isEdit) return;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<PostDraft>;
      if (draft.pollType) setPollType(draft.pollType);
      if (draft.category) setCategory(draft.category);
      if (typeof draft.title === 'string') setTitle(draft.title);
      if (typeof draft.priceText === 'string') setPriceText(draft.priceText);
      if (typeof draft.optionBTitle === 'string') setOptionBTitle(draft.optionBTitle);
      if (typeof draft.optionBPriceText === 'string') setOptionBPriceText(draft.optionBPriceText);
      if (draft.optionBImageUrl !== undefined) setOptionBImageUrl(draft.optionBImageUrl);
      if (typeof draft.productUrl === 'string') setProductUrl(draft.productUrl);
      if (typeof draft.description === 'string') setDescription(draft.description);
      if (Array.isArray(draft.imageUrls)) setImageUrls(draft.imageUrls.slice(0, 5));
      if (draft.durationPreset) setDurationPreset(draft.durationPreset);
      if (typeof draft.customDeadline === 'string') setCustomDeadline(draft.customDeadline);
    } catch {
      // ignore corrupted draft
    }
  }, [isEdit]);

  const computedDeadline = useMemo(() => {
    const now = Date.now();
    switch (durationPreset) {
      case '6h':
        return new Date(now + 6 * 3600 * 1000);
      case '24h':
        return new Date(now + 24 * 3600 * 1000);
      case '3d':
        return new Date(now + 3 * 24 * 3600 * 1000);
      case '7d':
        return new Date(now + 7 * 24 * 3600 * 1000);
      case 'custom': {
        const d = new Date(customDeadline);
        return Number.isNaN(d.getTime()) ? new Date(now + 24 * 3600 * 1000) : d;
      }
    }
  }, [durationPreset, customDeadline]);

  const formatNumericInput = (raw: string): string => {
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) return '';
    return Number(digits).toLocaleString('ko-KR');
  };

  const parseNumericInput = (formatted: string): number => {
    const digits = formatted.replace(/[^0-9]/g, '');
    return digits ? Number(digits) : 0;
  };

  const handleSaveDraft = () => {
    const draft: PostDraft = {
      pollType,
      category,
      title,
      priceText,
      optionBTitle,
      optionBPriceText,
      optionBImageUrl,
      productUrl,
      description,
      imageUrls,
      durationPreset,
      customDeadline,
    };
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    onNotify('success', '작성 중인 내용을 임시저장했어요.');
  };

  const handleClearForm = () => {
    setPollType('buy_or_not');
    setCategory('패션');
    setTitle('');
    setPriceText('');
    setOptionBTitle('');
    setOptionBPriceText('');
    setOptionBImageUrl(null);
    setProductUrl('');
    setDescription('');
    setImageUrls([]);
    setDurationPreset('24h');
    setCustomDeadline(getDefaultCustomDatetime());
    if (!isEdit) {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
    onNotify('info', '입력 내용을 초기화했어요.');
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    if (!currentUserId) {
      onNotify('info', '사진을 업로드하려면 먼저 로그인해 주세요.');
      onRequireAuth();
      return;
    }

    const remainingSlots = 5 - imageUrls.length;
    if (remainingSlots <= 0) {
      onNotify('error', '상품 사진은 최대 5장까지 올릴 수 있어요.');
      return;
    }

    const selected = files.slice(0, remainingSlots);
    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of selected) {
        const publicUrl = await uploadProductImage(currentUserId, file, 'product');
        uploadedUrls.push(publicUrl);
      }
      setImageUrls((prev) => [...prev, ...uploadedUrls].slice(0, 5));
      onNotify('success', `${uploadedUrls.length}장의 사진이 업로드되었어요.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : '이미지 업로드 중 오류가 발생했어요.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleUploadOptionBPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!currentUserId) {
      onNotify('info', '사진을 업로드하려면 먼저 로그인해 주세요.');
      onRequireAuth();
      return;
    }

    setUploadingB(true);
    try {
      const publicUrl = await uploadProductImage(currentUserId, file, 'option_b');
      setOptionBImageUrl(publicUrl);
      onNotify('success', 'B 상품 사진이 업로드되었어요.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : '이미지 업로드 중 오류가 발생했어요.'
      );
    } finally {
      setUploadingB(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentUserId) {
      onNotify('info', '고민을 등록하려면 로그인이 필요해요.');
      onRequireAuth();
      return;
    }

    const trimmedTitle = title.trim();
    const priceKrw = parseNumericInput(priceText);
    const trimmedDesc = description.trim();

    if (!trimmedTitle) {
      onNotify('error', '상품명을 입력해 주세요.');
      return;
    }
    if (priceKrw <= 0) {
      onNotify('error', '가격을 1원 이상 입력해 주세요.');
      return;
    }

    let safeUrl: string | null = null;
    if (productUrl.trim()) {
      safeUrl = sanitizeHttpUrl(productUrl);
      if (!safeUrl) {
        onNotify('error', '구매 링크는 http:// 또는 https://로 시작하는 주소만 가능해요.');
        return;
      }
    }

    if (trimmedDesc.length > 500) {
      onNotify('error', '고민 이유는 500자 이하로 입력해 주세요.');
      return;
    }

    let optionBPrice: number | null = null;
    if (pollType === 'comparison') {
      if (!optionBTitle.trim()) {
        onNotify('error', '비교할 B 상품명을 입력해 주세요.');
        return;
      }
      optionBPrice = parseNumericInput(optionBPriceText);
      if (optionBPrice <= 0) {
        onNotify('error', 'B 상품 가격을 1원 이상 입력해 주세요.');
        return;
      }
    }

    if (computedDeadline.getTime() <= Date.now() + 5 * 60 * 1000) {
      onNotify('error', '투표 마감 시각은 현재보다 이후로 설정해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: trimmedTitle,
        price_krw: priceKrw,
        category,
        description: trimmedDesc,
        image_urls: imageUrls,
        product_url: safeUrl,
        poll_type: pollType,
        option_a: pollType === 'buy_or_not' ? '사자' : trimmedTitle,
        option_b: pollType === 'buy_or_not' ? '참자' : optionBTitle.trim(),
        option_b_price_krw: pollType === 'comparison' ? optionBPrice : null,
        option_b_image_url: pollType === 'comparison' ? optionBImageUrl : null,
        deadline: computedDeadline.toISOString(),
      };

      if (editingPost) {
        const updated = await updatePost(editingPost.id, currentUserId, payload);
        onNotify('success', '구매 고민이 수정되었어요.');
        await onSuccess(updated.id, true);
      } else {
        const created = await createPost({
          userId: currentUserId,
          ...payload,
        });
        localStorage.removeItem(DRAFT_STORAGE_KEY);
        onNotify('success', '구매 고민이 등록되었어요!');
        await onSuccess(created.id, false);
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : '등록 중 오류가 발생했어요. 다시 시도해 주세요.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF9F1] pb-16 md:pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FFF9F1]/95 backdrop-blur-md border-b border-[#EFE6DC]/70">
        <div className="max-w-[430px] md:max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="w-10 h-10 rounded-full hover:bg-white flex items-center justify-center text-[#30292B]"
              aria-label="닫기"
            >
              <X size={20} />
            </button>
            <h1 className="text-[17px] font-extrabold text-[#30292B]">
              {isEdit ? '구매 고민 수정하기' : '구매 고민 올리기'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {!isEdit && (
              <button
                type="button"
                onClick={handleSaveDraft}
                className="h-9 px-3 rounded-full bg-white border border-[#EFE6DC] text-xs font-bold text-[#30292B] hover:border-[#D65D86]"
              >
                임시저장
              </button>
            )}
            <button
              type="button"
              onClick={handleClearForm}
              className="w-9 h-9 rounded-full bg-white border border-[#EFE6DC] text-[#6A5C5F] hover:text-[#D65D86] flex items-center justify-center"
              aria-label="입력 초기화"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[430px] md:max-w-3xl mx-auto px-4 pt-3.5">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Tip Banner */}
          <div className="rounded-2xl bg-[#F8DCE6] px-4 py-3 flex items-center gap-2 text-[13px] font-bold text-[#30292B]">
            <Sparkles size={16} className="text-[#D65D86] shrink-0" />
            <span>결제 버튼 누르기 전 3분! 커뮤니티에 먼저 물어보세요</span>
          </div>

          {/* Poll Type Toggle */}
          <div className="grid grid-cols-2 bg-[#EFE6DC]/70 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setPollType('buy_or_not')}
              className={`py-2.5 rounded-xl text-[13px] font-bold transition-all ${
                pollType === 'buy_or_not'
                  ? 'bg-white text-[#30292B] shadow-xs'
                  : 'text-[#7D6C70] hover:text-[#30292B]'
              }`}
            >
              사자 VS 참자 (일반)
            </button>
            <button
              type="button"
              onClick={() => setPollType('comparison')}
              className={`py-2.5 rounded-xl text-[13px] font-bold transition-all ${
                pollType === 'comparison'
                  ? 'bg-white text-[#30292B] shadow-xs'
                  : 'text-[#7D6C70] hover:text-[#30292B]'
              }`}
            >
              A VS B (비교)
            </button>
          </div>

          {/* Product Photos Upload */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-extrabold text-[#30292B]">
                {pollType === 'comparison' ? 'A 상품 사진' : '상품 사진'}
              </span>
              <span className="text-xs font-semibold text-[#8C7B7E] tabular-nums">
                {imageUrls.length} / 5장
              </span>
            </div>

            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                disabled={uploading || imageUrls.length >= 5}
                onClick={() => fileInputRef.current?.click()}
                className="w-[100px] h-[100px] rounded-2xl border-2 border-dashed border-[#D8C9C0] bg-white hover:border-[#D65D86] flex flex-col items-center justify-center gap-1.5 text-[#7D6C70] shrink-0 transition-colors disabled:opacity-50"
              >
                <ImagePlus size={22} />
                <span className="text-[11px] font-bold text-center leading-tight">
                  {uploading ? '업로드 중...' : '+ 사진 추가\n(최대 5장)'}
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadPhotos}
                className="hidden"
              />

              {imageUrls.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative w-[100px] h-[100px] rounded-2xl overflow-hidden bg-white border border-[#EFE6DC] shrink-0"
                >
                  <ProductImage
                    src={url}
                    alt={`업로드 상품 사진 ${idx + 1}`}
                    className="w-full h-full object-cover"
                    iconSize={20}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImageUrls((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                    }
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#30292B]/80 text-white flex items-center justify-center hover:bg-[#30292B]"
                    aria-label="사진 삭제"
                  >
                    <X size={13} />
                  </button>
                  {idx === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#D65D86] text-white text-[10px] font-bold">
                      대표
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Category Selector */}
          <section className="space-y-2">
            <span className="block text-[13px] font-extrabold text-[#30292B]">카테고리</span>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`h-9 px-4 rounded-full text-[13px] font-bold transition-all ${
                      active
                        ? 'bg-[#D65D86] text-white'
                        : 'bg-white border border-[#EFE6DC] text-[#5E5255] hover:border-[#D65D86]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Main Input Form Card */}
          <section className="bg-white rounded-[24px] p-4 border border-[#F1E8DF] shadow-[0_2px_12px_rgba(48,41,43,0.03)] space-y-4">
            {/* Title */}
            <div>
              <label
                htmlFor="post-title"
                className="block text-[13px] font-extrabold text-[#30292B] mb-1.5"
              >
                {pollType === 'comparison' ? 'A 상품명 (또는 고민 제목)' : '상품명'}
              </label>
              <input
                id="post-title"
                type="text"
                required
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="메종 로즈 울 트렌치코트"
                className="w-full h-12 px-4 rounded-2xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86]"
              />
            </div>

            {/* Price */}
            <div>
              <label
                htmlFor="post-price"
                className="block text-[13px] font-extrabold text-[#30292B] mb-1.5"
              >
                {pollType === 'comparison' ? 'A 상품 가격' : '가격'}
              </label>
              <div className="relative flex items-center">
                <input
                  id="post-price"
                  type="text"
                  inputMode="numeric"
                  required
                  value={priceText}
                  onChange={(e) => setPriceText(formatNumericInput(e.target.value))}
                  placeholder="189,000"
                  className="w-full h-12 pl-4 pr-10 rounded-2xl border border-[#EAE0D5] bg-white text-sm font-bold text-[#30292B] tabular-nums placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86]"
                />
                <span className="absolute right-4 text-sm font-bold text-[#7D6C70]">원</span>
              </div>
            </div>

            {/* Comparison Option B Inputs */}
            {pollType === 'comparison' && (
              <div className="rounded-2xl bg-[#FFF9F1] border border-[#EFE6DC] p-3.5 space-y-3">
                <div className="text-xs font-extrabold text-[#D65D86]">비교할 B 상품 정보</div>

                <div>
                  <label
                    htmlFor="post-option-b"
                    className="block text-xs font-bold text-[#30292B] mb-1"
                  >
                    B 상품명
                  </label>
                  <input
                    id="post-option-b"
                    type="text"
                    required
                    maxLength={80}
                    value={optionBTitle}
                    onChange={(e) => setOptionBTitle(e.target.value)}
                    placeholder="비교할 다른 상품명을 입력해 주세요"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] focus:outline-none focus:border-[#D65D86]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="post-option-b-price"
                    className="block text-xs font-bold text-[#30292B] mb-1"
                  >
                    B 상품 가격
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="post-option-b-price"
                      type="text"
                      inputMode="numeric"
                      required
                      value={optionBPriceText}
                      onChange={(e) => setOptionBPriceText(formatNumericInput(e.target.value))}
                      placeholder="149,000"
                      className="w-full h-11 pl-3.5 pr-9 rounded-xl border border-[#EAE0D5] bg-white text-sm font-bold text-[#30292B] tabular-nums focus:outline-none focus:border-[#D65D86]"
                    />
                    <span className="absolute right-3.5 text-xs font-bold text-[#7D6C70]">원</span>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-[#30292B] mb-1.5">B 상품 사진</span>
                  <div className="flex items-center gap-3">
                    {optionBImageUrl ? (
                      <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#EAE0D5] bg-white shrink-0">
                        <ProductImage
                          src={optionBImageUrl}
                          alt="B 상품 이미지"
                          className="w-full h-full object-cover"
                          iconSize={16}
                        />
                        <button
                          type="button"
                          onClick={() => setOptionBImageUrl(null)}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#30292B]/80 text-white flex items-center justify-center"
                          aria-label="B 상품 사진 삭제"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={uploadingB}
                        onClick={() => fileInputBRef.current?.click()}
                        className="h-11 px-4 rounded-xl border border-dashed border-[#D8C9C0] bg-white text-xs font-bold text-[#5E5255] hover:border-[#D65D86] flex items-center gap-1.5"
                      >
                        <ImagePlus size={15} />
                        <span>{uploadingB ? '업로드 중...' : 'B 상품 사진 업로드'}</span>
                      </button>
                    )}
                    <input
                      ref={fileInputBRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadOptionBPhoto}
                      className="hidden"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Product URL */}
            <div>
              <label
                htmlFor="post-url"
                className="block text-[13px] font-extrabold text-[#30292B] mb-1.5"
              >
                구매 링크
              </label>
              <div className="relative flex items-center">
                <Link2 size={16} className="absolute left-3.5 text-[#9E8B8E]" />
                <input
                  id="post-url"
                  type="url"
                  value={productUrl}
                  onChange={(e) => setProductUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-12 pl-10 pr-4 rounded-2xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86]"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#8C7B7E]">
                (선택) 링크가 없어도 사진과 가격만으로 올릴 수 있어요
              </p>
            </div>

            {/* Description */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="post-description"
                  className="text-[13px] font-extrabold text-[#30292B]"
                >
                  고민 이유
                </label>
                <span className="text-xs font-semibold text-[#8C7B7E] tabular-nums">
                  {description.length}/500자
                </span>
              </div>
              <textarea
                id="post-description"
                rows={4}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 500))}
                placeholder="작년에 산 베이지 코트랑 색이 겹치는데 핏이 너무 예뻐서 자꾸 아른거려요."
                className="w-full p-4 rounded-2xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] leading-relaxed placeholder:text-[#B9AAAD] focus:outline-none focus:border-[#D65D86] resize-none"
              />
            </div>

            {/* Vote Deadline */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#30292B]">
                <CalendarClock size={16} className="text-[#D65D86]" />
                <span>투표 종료 기간</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: '6h', label: '6시간' },
                    { key: '24h', label: '24시간' },
                    { key: '3d', label: '3일' },
                    { key: '7d', label: '7일' },
                    { key: 'custom', label: '직접 설정' },
                  ] as const
                ).map((item) => {
                  const active = durationPreset === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setDurationPreset(item.key)}
                      className={`h-9 px-3.5 rounded-full text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#D65D86] text-white'
                          : 'bg-white border border-[#EAE0D5] text-[#5E5255] hover:border-[#D65D86]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {durationPreset === 'custom' && (
                <input
                  type="datetime-local"
                  value={customDeadline}
                  onChange={(e) => setCustomDeadline(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#EAE0D5] bg-white text-sm text-[#30292B] focus:outline-none focus:border-[#D65D86]"
                />
              )}

              <div className="rounded-2xl bg-[#F6EFE7] px-4 py-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#7D6C70]">마감 예정 시각</span>
                <span className="font-extrabold text-[#30292B] tabular-nums">
                  {formatDeadlineKorean(computedDeadline)}
                </span>
              </div>
            </div>
          </section>

          {/* Submit CTA */}
          <button
            type="submit"
            disabled={submitting || uploading || uploadingB}
            className="w-full h-[54px] rounded-[20px] bg-[#D65D86] hover:bg-[#C34E76] active:scale-[0.99] text-white font-bold text-[15px] shadow-sm transition-all disabled:opacity-60"
          >
            {submitting
              ? isEdit
                ? '수정 중...'
                : '등록 중...'
              : isEdit
                ? '수정 완료하기'
                : '고민 올리고 투표 받기'}
          </button>
        </form>
      </main>
    </div>
  );
}
