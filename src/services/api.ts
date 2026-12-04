import { supabase } from '../lib/supabase';
import type {
  BookmarkRow,
  Category,
  CommentRow,
  EnrichedComment,
  EnrichedPost,
  LikeRow,
  MonthlyStatistic,
  PollType,
  Post,
  PostStatistics,
  Profile,
  PurchaseRecord,
  PurchaseStatus,
  Vote,
  VoteChoice,
} from '../types/database';
import { normalizeMonthKey } from '../utils/format';

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, nickname, avatar_url, bio, interests, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  return data;
}

export async function checkNicknameAvailable(
  nickname: string,
  excludeUserId?: string
): Promise<boolean> {
  const trimmed = nickname.trim();
  if (!trimmed) return false;

  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('nickname', trimmed)
    .limit(5);

  if (error) {
    throw error;
  }

  if (!data || data.length === 0) return true;
  if (excludeUserId) {
    return data.every((row) => row.id === excludeUserId);
  }
  return false;
}

export async function saveProfile(params: {
  userId: string;
  nickname: string;
  avatar_url: string | null;
  bio?: string | null;
  interests: string[];
}): Promise<Profile> {
  const { userId, nickname, avatar_url, bio, interests } = params;
  // Update auto-created profile row first; fallback to upsert if trigger didn't create it yet
  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update({
      nickname: nickname.trim(),
      avatar_url,
      bio: bio ?? null,
      interests,
    })
    .eq('id', userId)
    .select('id, nickname, avatar_url, bio, interests, created_at')
    .maybeSingle();

  if (updateError) {
    throw updateError;
  }

  if (updated) {
    return updated;
  }

  const { data: upserted, error: upsertError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        nickname: nickname.trim(),
        avatar_url,
        bio: bio ?? null,
        interests,
      },
      { onConflict: 'id' }
    )
    .select('id, nickname, avatar_url, bio, interests, created_at')
    .single();

  if (upsertError) {
    throw upsertError;
  }
  return upserted;
}

export async function uploadProductImage(
  userId: string,
  file: File,
  prefix = 'item'
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일만 업로드할 수 있어요.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('이미지 크기는 8MB 이하만 업로드할 수 있어요.');
  }

  const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
  const uniqueId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const filePath = `${userId}/${prefix}_${Date.now()}_${uniqueId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('product-images')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function fetchEnrichedPosts(currentUserId: string | null): Promise<EnrichedPost[]> {
  const { data: posts, error: postsError } = await supabase
    .from('posts')
    .select(
      'id, user_id, title, price_krw, category, description, image_urls, product_url, poll_type, option_a, option_b, option_b_price_krw, option_b_image_url, deadline, is_demo, created_at'
    )
    .order('created_at', { ascending: false });

  if (postsError) {
    throw postsError;
  }

  const postList: Post[] = (posts ?? []) as Post[];
  if (postList.length === 0) return [];

  const postIds = postList.map((p) => p.id);
  const userIds = Array.from(
    new Set(postList.map((p) => p.user_id).filter((id): id is string => Boolean(id)))
  );

  const [statsRes, profilesRes, votesRes, likesRes, bookmarksRes, recordsRes] = await Promise.all([
    supabase
      .from('post_statistics')
      .select('post_id, total_votes, votes_a, votes_b, like_count, comment_count')
      .in('post_id', postIds),
    userIds.length > 0
      ? supabase
          .from('profiles')
          .select('id, nickname, avatar_url, bio')
          .in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
    currentUserId
      ? supabase
          .from('votes')
          .select('post_id, choice')
          .eq('user_id', currentUserId)
          .in('post_id', postIds)
      : Promise.resolve({ data: [], error: null }),
    currentUserId
      ? supabase
          .from('likes')
          .select('post_id')
          .eq('user_id', currentUserId)
          .in('post_id', postIds)
      : Promise.resolve({ data: [], error: null }),
    currentUserId
      ? supabase
          .from('bookmarks')
          .select('post_id')
          .eq('user_id', currentUserId)
          .in('post_id', postIds)
      : Promise.resolve({ data: [], error: null }),
    currentUserId
      ? supabase
          .from('purchase_records')
          .select('id, post_id, user_id, status, amount_krw, selected_option, decided_at, created_at')
          .eq('user_id', currentUserId)
          .in('post_id', postIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (statsRes.error) throw statsRes.error;

  const statsMap = new Map<string, PostStatistics>();
  for (const s of (statsRes.data ?? []) as PostStatistics[]) {
    statsMap.set(s.post_id, {
      post_id: s.post_id,
      total_votes: Number(s.total_votes) || 0,
      votes_a: Number(s.votes_a) || 0,
      votes_b: Number(s.votes_b) || 0,
      like_count: Number(s.like_count) || 0,
      comment_count: Number(s.comment_count) || 0,
    });
  }

  const profileMap = new Map<string, Pick<Profile, 'id' | 'nickname' | 'avatar_url' | 'bio'>>();
  for (const prof of (profilesRes.data ?? []) as Pick<
    Profile,
    'id' | 'nickname' | 'avatar_url' | 'bio'
  >[]) {
    profileMap.set(prof.id, prof);
  }

  const voteMap = new Map<string, VoteChoice>();
  for (const v of (votesRes.data ?? []) as Pick<Vote, 'post_id' | 'choice'>[]) {
    voteMap.set(v.post_id, v.choice);
  }

  const likeSet = new Set<string>(
    ((likesRes.data ?? []) as Pick<LikeRow, 'post_id'>[]).map((l) => l.post_id)
  );

  const bookmarkSet = new Set<string>(
    ((bookmarksRes.data ?? []) as Pick<BookmarkRow, 'post_id'>[]).map((b) => b.post_id)
  );

  const recordMap = new Map<string, PurchaseRecord>();
  for (const r of (recordsRes.data ?? []) as PurchaseRecord[]) {
    recordMap.set(r.post_id, r);
  }

  return postList.map((post) => {
    const stats = statsMap.get(post.id) ?? {
      post_id: post.id,
      total_votes: 0,
      votes_a: 0,
      votes_b: 0,
      like_count: 0,
      comment_count: 0,
    };

    return {
      ...post,
      image_urls: Array.isArray(post.image_urls) ? post.image_urls : [],
      author: post.user_id ? profileMap.get(post.user_id) ?? null : null,
      stats,
      userVote: voteMap.get(post.id) ?? null,
      userLiked: likeSet.has(post.id),
      userBookmarked: bookmarkSet.has(post.id),
      userPurchaseRecord: recordMap.get(post.id) ?? null,
    };
  });
}

export async function fetchPostById(
  postId: string,
  currentUserId: string | null
): Promise<EnrichedPost | null> {
  const { data: post, error } = await supabase
    .from('posts')
    .select(
      'id, user_id, title, price_krw, category, description, image_urls, product_url, poll_type, option_a, option_b, option_b_price_krw, option_b_image_url, deadline, is_demo, created_at'
    )
    .eq('id', postId)
    .maybeSingle();

  if (error) throw error;
  if (!post) return null;

  const [statsRes, profileRes, voteRes, likeRes, bookmarkRes, recordRes] = await Promise.all([
    supabase
      .from('post_statistics')
      .select('post_id, total_votes, votes_a, votes_b, like_count, comment_count')
      .eq('post_id', postId)
      .maybeSingle(),
    post.user_id
      ? supabase
          .from('profiles')
          .select('id, nickname, avatar_url, bio')
          .eq('id', post.user_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('votes')
          .select('choice')
          .eq('post_id', postId)
          .eq('user_id', currentUserId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('likes')
          .select('id')
          .eq('post_id', postId)
          .eq('user_id', currentUserId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('bookmarks')
          .select('id')
          .eq('post_id', postId)
          .eq('user_id', currentUserId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    currentUserId
      ? supabase
          .from('purchase_records')
          .select('id, post_id, user_id, status, amount_krw, selected_option, decided_at, created_at')
          .eq('post_id', postId)
          .eq('user_id', currentUserId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const stats: PostStatistics = statsRes.data
    ? {
        post_id: statsRes.data.post_id,
        total_votes: Number(statsRes.data.total_votes) || 0,
        votes_a: Number(statsRes.data.votes_a) || 0,
        votes_b: Number(statsRes.data.votes_b) || 0,
        like_count: Number(statsRes.data.like_count) || 0,
        comment_count: Number(statsRes.data.comment_count) || 0,
      }
    : {
        post_id: post.id,
        total_votes: 0,
        votes_a: 0,
        votes_b: 0,
        like_count: 0,
        comment_count: 0,
      };

  return {
    ...(post as Post),
    image_urls: Array.isArray(post.image_urls) ? post.image_urls : [],
    author: profileRes.data ?? null,
    stats,
    userVote: (voteRes.data?.choice as VoteChoice) ?? null,
    userLiked: Boolean(likeRes.data),
    userBookmarked: Boolean(bookmarkRes.data),
    userPurchaseRecord: (recordRes.data as PurchaseRecord) ?? null,
  };
}

export async function castVote(
  postId: string,
  userId: string,
  choice: VoteChoice
): Promise<void> {
  const { data: existing, error: checkError } = await supabase
    .from('votes')
    .select('id')
    .eq('post_id', postId)
    .eq('user_id', userId)
    .maybeSingle();

  if (checkError) throw checkError;
  if (existing) {
    throw new Error('이미 투표에 참여하셨습니다.');
  }

  const { error } = await supabase.from('votes').insert({
    post_id: postId,
    user_id: userId,
    choice,
  });

  if (error) {
    if (error.code === '23505') {
      throw new Error('이미 투표에 참여하셨습니다.');
    }
    throw error;
  }
}

export async function toggleLike(
  postId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  if (currentlyLiked) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase.from('likes').insert({
      post_id: postId,
      user_id: userId,
    });
    if (error && error.code !== '23505') throw error;
    return true;
  }
}

export async function toggleBookmark(
  postId: string,
  userId: string,
  currentlyBookmarked: boolean
): Promise<boolean> {
  if (currentlyBookmarked) {
    const { error } = await supabase
      .from('bookmarks')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase.from('bookmarks').insert({
      post_id: postId,
      user_id: userId,
    });
    if (error && error.code !== '23505') throw error;
    return true;
  }
}

export async function fetchComments(postId: string): Promise<EnrichedComment[]> {
  const { data: comments, error } = await supabase
    .from('comments')
    .select('id, post_id, user_id, content, recommendation, created_at')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  const rows = (comments ?? []) as CommentRow[];
  if (rows.length === 0) return [];

  const userIds = Array.from(new Set(rows.map((c) => c.user_id).filter(Boolean)));
  const { data: profiles } =
    userIds.length > 0
      ? await supabase.from('profiles').select('id, nickname, avatar_url').in('id', userIds)
      : { data: [] };

  const profileMap = new Map<string, Pick<Profile, 'id' | 'nickname' | 'avatar_url'>>();
  for (const p of (profiles ?? []) as Pick<Profile, 'id' | 'nickname' | 'avatar_url'>[]) {
    profileMap.set(p.id, p);
  }

  return rows.map((c) => ({
    ...c,
    author: profileMap.get(c.user_id) ?? null,
  }));
}

export async function createComment(params: {
  postId: string;
  userId: string;
  content: string;
  recommendation: VoteChoice;
}): Promise<void> {
  const trimmed = params.content.trim();
  if (!trimmed) {
    throw new Error('조언 내용을 입력해 주세요.');
  }

  const { error } = await supabase.from('comments').insert({
    post_id: params.postId,
    user_id: params.userId,
    content: trimmed,
    recommendation: params.recommendation,
  });

  if (error) throw error;
}

export async function upsertPurchaseRecord(params: {
  postId: string;
  userId: string;
  status: PurchaseStatus;
  amountKrw: number;
  selectedOption: VoteChoice | null;
}): Promise<PurchaseRecord> {
  const payload = {
    post_id: params.postId,
    user_id: params.userId,
    status: params.status,
    amount_krw: Math.max(0, Math.round(params.amountKrw)),
    selected_option: params.selectedOption,
    decided_at: params.status === 'pending' ? null : new Date().toISOString(),
  };

  // Attempt native UPSERT on (post_id, user_id)
  const { data: upsertData, error: upsertError } = await supabase
    .from('purchase_records')
    .upsert(payload, { onConflict: 'post_id,user_id' })
    .select('id, post_id, user_id, status, amount_krw, selected_option, decided_at, created_at')
    .maybeSingle();

  if (!upsertError && upsertData) {
    return upsertData as PurchaseRecord;
  }

  // Fallback if composite unique constraint differs in Postgres
  const { data: existing, error: selectErr } = await supabase
    .from('purchase_records')
    .select('id')
    .eq('post_id', params.postId)
    .eq('user_id', params.userId)
    .maybeSingle();

  if (selectErr) throw selectErr;

  if (existing) {
    const { data: updated, error: updateErr } = await supabase
      .from('purchase_records')
      .update({
        status: payload.status,
        amount_krw: payload.amount_krw,
        selected_option: payload.selected_option,
        decided_at: payload.decided_at,
      })
      .eq('id', existing.id)
      .eq('user_id', params.userId)
      .select('id, post_id, user_id, status, amount_krw, selected_option, decided_at, created_at')
      .single();

    if (updateErr) throw updateErr;
    return updated as PurchaseRecord;
  }

  const { data: inserted, error: insertErr } = await supabase
    .from('purchase_records')
    .insert(payload)
    .select('id, post_id, user_id, status, amount_krw, selected_option, decided_at, created_at')
    .single();

  if (insertErr) throw insertErr;
  return inserted as PurchaseRecord;
}

export async function createPost(params: {
  userId: string;
  title: string;
  price_krw: number;
  category: Category;
  description: string;
  image_urls: string[];
  product_url: string | null;
  poll_type: PollType;
  option_a: string;
  option_b: string;
  option_b_price_krw: number | null;
  option_b_image_url: string | null;
  deadline: string;
}): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .insert({
      user_id: params.userId,
      title: params.title.trim(),
      price_krw: Math.max(0, Math.round(params.price_krw)),
      category: params.category,
      description: params.description.trim(),
      image_urls: params.image_urls,
      product_url: params.product_url,
      poll_type: params.poll_type,
      option_a: params.option_a.trim(),
      option_b: params.option_b.trim(),
      option_b_price_krw:
        params.option_b_price_krw !== null ? Math.max(0, Math.round(params.option_b_price_krw)) : null,
      option_b_image_url: params.option_b_image_url,
      deadline: params.deadline,
      is_demo: false,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as Post;
}

export async function updatePost(
  postId: string,
  userId: string,
  params: {
    title: string;
    price_krw: number;
    category: Category;
    description: string;
    image_urls: string[];
    product_url: string | null;
    poll_type: PollType;
    option_a: string;
    option_b: string;
    option_b_price_krw: number | null;
    option_b_image_url: string | null;
    deadline: string;
  }
): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .update({
      title: params.title.trim(),
      price_krw: Math.max(0, Math.round(params.price_krw)),
      category: params.category,
      description: params.description.trim(),
      image_urls: params.image_urls,
      product_url: params.product_url,
      poll_type: params.poll_type,
      option_a: params.option_a.trim(),
      option_b: params.option_b.trim(),
      option_b_price_krw:
        params.option_b_price_krw !== null ? Math.max(0, Math.round(params.option_b_price_krw)) : null,
      option_b_image_url: params.option_b_image_url,
      deadline: params.deadline,
    })
    .eq('id', postId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data as Post;
}

export async function deletePost(postId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function fetchUserMonthlyStatistics(userId: string): Promise<MonthlyStatistic[]> {
  const { data, error } = await supabase
    .from('monthly_statistics')
    .select('user_id, month, total_spent, total_saved, purchased_count, skipped_count')
    .eq('user_id', userId);

  if (error) throw error;

  return ((data ?? []) as MonthlyStatistic[]).map((row) => ({
    user_id: row.user_id,
    month: normalizeMonthKey(row.month),
    total_spent: Number(row.total_spent) || 0,
    total_saved: Number(row.total_saved) || 0,
    purchased_count: Number(row.purchased_count) || 0,
    skipped_count: Number(row.skipped_count) || 0,
  }));
}

export async function fetchUserPurchaseRecords(userId: string): Promise<PurchaseRecord[]> {
  const { data, error } = await supabase
    .from('purchase_records')
    .select('id, post_id, user_id, status, amount_krw, selected_option, decided_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as PurchaseRecord[];
}

export async function fetchUserVotes(userId: string): Promise<Vote[]> {
  const { data, error } = await supabase
    .from('votes')
    .select('id, post_id, user_id, choice, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Vote[];
}
