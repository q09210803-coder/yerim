import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import {
  castVote,
  createComment,
  deletePost,
  fetchComments,
  fetchEnrichedPosts,
  fetchPostById,
  fetchProfile,
  fetchUserMonthlyStatistics,
  fetchUserPurchaseRecords,
  fetchUserVotes,
  toggleBookmark,
  toggleLike,
  upsertPurchaseRecord,
} from './services/api';
import type {
  AppScreen,
  EnrichedComment,
  EnrichedPost,
  MonthlyStatistic,
  Profile,
  PurchaseRecord,
  PurchaseStatus,
  Vote,
  VoteChoice,
} from './types/database';
import { formatCountdown, formatKRW } from './utils/format';
import { BottomNav } from './components/BottomNav';
import { ToastContainer, type ToastMessage } from './components/Toast';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { HomeFeedScreen } from './screens/HomeFeedScreen';
import { PostDetailScreen } from './screens/PostDetailScreen';
import { CreatePostScreen } from './screens/CreatePostScreen';
import { RankingWishlistScreen } from './screens/RankingWishlistScreen';
import { MyPageScreen } from './screens/MyPageScreen';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guestMode, setGuestMode] = useState(false);

  const [screen, setScreen] = useState<AppScreen>('onboarding');
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('home');

  const [posts, setPosts] = useState<EnrichedPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);

  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [detailPost, setDetailPost] = useState<EnrichedPost | null>(null);
  const [detailComments, setDetailComments] = useState<EnrichedComment[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [editingPost, setEditingPost] = useState<EnrichedPost | null>(null);

  const [monthlyStats, setMonthlyStats] = useState<MonthlyStatistic[]>([]);
  const [userPurchaseRecords, setUserPurchaseRecords] = useState<PurchaseRecord[]>([]);
  const [userVotes, setUserVotes] = useState<Vote[]>([]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const currentUserId = session?.user?.id ?? null;

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Live 1-second tick for vote countdown timers
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load initial posts & user personal data
  const refreshPosts = useCallback(async (uid: string | null) => {
    try {
      const data = await fetchEnrichedPosts(uid);
      setPosts(data);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : '게시물을 불러오지 못했어요.'
      );
    } finally {
      setPostsLoading(false);
    }
  }, [notify]);

  const refreshMyData = useCallback(async (uid: string | null) => {
    if (!uid) {
      setMonthlyStats([]);
      setUserPurchaseRecords([]);
      setUserVotes([]);
      return;
    }
    try {
      const [mStats, records, votes] = await Promise.all([
        fetchUserMonthlyStatistics(uid),
        fetchUserPurchaseRecords(uid),
        fetchUserVotes(uid),
      ]);
      setMonthlyStats(mStats);
      setUserPurchaseRecords(records);
      setUserVotes(votes);
    } catch {
      // keep previous state silently if transient
    }
  }, []);

  const refreshProfileAndRoute = useCallback(
    async (nextSession: Session | null) => {
      if (!nextSession?.user) {
        setProfile(null);
        return;
      }
      try {
        const prof = await fetchProfile(nextSession.user.id);
        setProfile(prof);
        if (prof && prof.nickname) {
          setGuestMode(false);
          setScreen((prev) => (prev === 'onboarding' ? 'home' : prev));
        } else {
          // Profile incomplete (e.g. just verified email)
          setScreen('onboarding');
        }
      } catch {
        setProfile(null);
      }
    },
    []
  );

  // Supabase Auth session lifecycle
  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await refreshProfileAndRoute(data.session);
      setAuthReady(true);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      refreshProfileAndRoute(nextSession);
      refreshPosts(nextSession?.user?.id ?? null);
      refreshMyData(nextSession?.user?.id ?? null);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [refreshMyData, refreshPosts, refreshProfileAndRoute]);

  // Initial data load when authReady
  useEffect(() => {
    if (!authReady) return;
    setPostsLoading(true);
    refreshPosts(currentUserId);
    refreshMyData(currentUserId);
  }, [authReady, currentUserId, refreshMyData, refreshPosts]);

  // Load detail post & comments when selectedPostId changes
  const refreshDetail = useCallback(
    async (postId: string, uid: string | null) => {
      try {
        const [p, c] = await Promise.all([
          fetchPostById(postId, uid),
          fetchComments(postId),
        ]);
        setDetailPost(p);
        setDetailComments(c);
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : '상세 정보를 불러오지 못했어요.'
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (screen === 'detail' && selectedPostId) {
      setDetailLoading(true);
      refreshDetail(selectedPostId, currentUserId);
    }
  }, [screen, selectedPostId, currentUserId, refreshDetail]);

  // Supabase Realtime postgres_changes subscription
  useEffect(() => {
    if (!authReady) return;

    const channel = supabase
      .channel('buy-or-not-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        () => {
          refreshPosts(currentUserId);
          if (screen === 'detail' && selectedPostId) {
            refreshDetail(selectedPostId, currentUserId);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'votes' },
        () => {
          refreshPosts(currentUserId);
          if (currentUserId) refreshMyData(currentUserId);
          if (screen === 'detail' && selectedPostId) {
            refreshDetail(selectedPostId, currentUserId);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments' },
        () => {
          refreshPosts(currentUserId);
          if (screen === 'detail' && selectedPostId) {
            refreshDetail(selectedPostId, currentUserId);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'likes' },
        () => {
          refreshPosts(currentUserId);
          if (screen === 'detail' && selectedPostId) {
            refreshDetail(selectedPostId, currentUserId);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookmarks' },
        () => {
          refreshPosts(currentUserId);
          if (screen === 'detail' && selectedPostId) {
            refreshDetail(selectedPostId, currentUserId);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'purchase_records' },
        () => {
          refreshPosts(currentUserId);
          if (currentUserId) refreshMyData(currentUserId);
          if (screen === 'detail' && selectedPostId) {
            refreshDetail(selectedPostId, currentUserId);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [authReady, currentUserId, screen, selectedPostId, refreshPosts, refreshMyData, refreshDetail]);

  const requireAuth = useCallback(() => {
    notify('info', '로그인이 필요한 기능이에요. 로그인 화면으로 이동합니다.');
    setGuestMode(false);
    setScreen('onboarding');
  }, [notify]);

  const handleNavigate = (target: AppScreen) => {
    if (target === 'create') {
      if (!currentUserId) {
        requireAuth();
        return;
      }
      setEditingPost(null);
      setPreviousScreen(screen === 'detail' ? 'home' : screen);
      setScreen('create');
      return;
    }
    setEditingPost(null);
    setScreen(target);
  };

  const handleSelectPost = (postId: string) => {
    setPreviousScreen(screen === 'detail' ? 'home' : screen);
    setSelectedPostId(postId);
    setScreen('detail');
  };

  const handleVote = async (post: EnrichedPost, choice: VoteChoice) => {
    if (!currentUserId) {
      requireAuth();
      return;
    }
    if (formatCountdown(post.deadline, nowMs).expired) {
      notify('error', '이미 투표가 마감된 게시물이에요.');
      return;
    }
    if (post.userVote !== null) {
      notify('info', '이미 투표에 참여하셨어요.');
      return;
    }
    try {
      await castVote(post.id, currentUserId, choice);
      notify('success', '투표가 반영되었어요!');
      await refreshPosts(currentUserId);
      await refreshMyData(currentUserId);
      if (screen === 'detail' && selectedPostId === post.id) {
        await refreshDetail(post.id, currentUserId);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '투표 처리 중 오류가 발생했어요.');
    }
  };

  const handleToggleLike = async (post: EnrichedPost) => {
    if (!currentUserId) {
      requireAuth();
      return;
    }
    try {
      await toggleLike(post.id, currentUserId, post.userLiked);
      await refreshPosts(currentUserId);
      if (screen === 'detail' && selectedPostId === post.id) {
        await refreshDetail(post.id, currentUserId);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '좋아요 처리 중 오류가 발생했어요.');
    }
  };

  const handleToggleBookmark = async (post: EnrichedPost) => {
    if (!currentUserId) {
      requireAuth();
      return;
    }
    try {
      const saved = await toggleBookmark(post.id, currentUserId, post.userBookmarked);
      notify('success', saved ? '위시리스트에 저장했어요.' : '위시리스트에서 제거했어요.');
      await refreshPosts(currentUserId);
      if (screen === 'detail' && selectedPostId === post.id) {
        await refreshDetail(post.id, currentUserId);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '저장 처리 중 오류가 발생했어요.');
    }
  };

  const handleSubmitComment = async (content: string, recommendation: VoteChoice) => {
    if (!currentUserId) {
      requireAuth();
      return;
    }
    if (!selectedPostId) return;
    try {
      await createComment({
        postId: selectedPostId,
        userId: currentUserId,
        content,
        recommendation,
      });
      notify('success', '구매 조언이 등록되었어요.');
      await refreshDetail(selectedPostId, currentUserId);
      await refreshPosts(currentUserId);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '댓글 등록에 실패했어요.');
    }
  };

  const handleSaveDecision = async (
    post: EnrichedPost,
    status: PurchaseStatus,
    selectedOption: VoteChoice | null,
    amountKrw: number
  ) => {
    if (!currentUserId) {
      requireAuth();
      return;
    }
    try {
      await upsertPurchaseRecord({
        postId: post.id,
        userId: currentUserId,
        status,
        amountKrw,
        selectedOption,
      });
      notify(
        'success',
        status === 'purchased'
          ? `구매 완료(${formatKRW(amountKrw)})로 기록되었어요.`
          : status === 'skipped'
            ? `구매 포기! ${formatKRW(amountKrw)} 절약으로 기록되었어요.`
            : '구매 예정으로 저장되었어요.'
      );
      await Promise.all([
        refreshPosts(currentUserId),
        refreshMyData(currentUserId),
        screen === 'detail' && selectedPostId === post.id
          ? refreshDetail(post.id, currentUserId)
          : Promise.resolve(),
      ]);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : '구매 기록 저장 중 오류가 발생했어요.'
      );
    }
  };

  const handleDeletePost = async (post: EnrichedPost) => {
    if (!currentUserId || post.user_id !== currentUserId) return;
    try {
      await deletePost(post.id, currentUserId);
      notify('success', '구매 고민이 삭제되었어요.');
      setSelectedPostId(null);
      setScreen('home');
      await refreshPosts(currentUserId);
      await refreshMyData(currentUserId);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '삭제 중 오류가 발생했어요.');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setGuestMode(false);
    setScreen('onboarding');
    notify('info', '로그아웃되었어요.');
  };

  const topCategoryLabel = useMemo(() => {
    if (posts.length === 0) return null;
    const counts = new Map<string, number>();
    for (const p of posts) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    let bestCat: string | null = null;
    let bestCount = 0;
    for (const [cat, cnt] of counts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestCat = cat;
      }
    }
    return bestCat;
  }, [posts]);

  const needsProfileCompletion = Boolean(currentUserId && (!profile || !profile.nickname));

  const showNavShell =
    screen !== 'onboarding' && screen !== 'create' && screen !== 'detail';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FFF9F1] flex flex-col items-center justify-center p-6">
        <div className="text-xl font-extrabold tracking-tight text-[#30292B]">BUY OR NOT?</div>
        <div className="text-xs font-medium text-[#8C7B7E] mt-1">살까 말까? 불러오는 중...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF9F1] text-[#30292B]">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {showNavShell && <BottomNav activeScreen={screen} onNavigate={handleNavigate} />}

      <div className={showNavShell || screen === 'detail' || screen === 'create' ? 'md:pl-60' : ''}>
        {screen !== 'onboarding' && (screen === 'detail' || screen === 'create') && (
          <div className="hidden md:block">
            <BottomNav activeScreen={screen} onNavigate={handleNavigate} />
          </div>
        )}

        {screen === 'onboarding' && (
          <OnboardingScreen
            currentUserId={currentUserId}
            existingProfile={profile}
            needsProfileCompletion={needsProfileCompletion}
            communityPostCount={posts.length}
            topCategoryLabel={topCategoryLabel}
            onBrowseGuest={() => {
              setGuestMode(true);
              setScreen('home');
            }}
            onAuthComplete={async () => {
              const { data } = await supabase.auth.getSession();
              setSession(data.session);
              if (data.session?.user) {
                const prof = await fetchProfile(data.session.user.id);
                setProfile(prof);
                await refreshPosts(data.session.user.id);
                await refreshMyData(data.session.user.id);
              }
              setGuestMode(false);
              setScreen('home');
            }}
            onNotify={notify}
          />
        )}

        {screen === 'home' && (
          <HomeFeedScreen
            posts={posts}
            loading={postsLoading}
            nowMs={nowMs}
            isGuest={!currentUserId || guestMode}
            onOpenAuth={() => {
              setGuestMode(false);
              setScreen('onboarding');
            }}
            onSelectPost={handleSelectPost}
            onVote={handleVote}
            onToggleLike={handleToggleLike}
            onToggleBookmark={handleToggleBookmark}
            onOpenCreate={() => handleNavigate('create')}
          />
        )}

        {screen === 'detail' && (
          <PostDetailScreen
            post={detailPost}
            comments={detailComments}
            loading={detailLoading}
            nowMs={nowMs}
            currentUserId={currentUserId}
            onBack={() => setScreen(previousScreen === 'detail' ? 'home' : previousScreen)}
            onVote={handleVote}
            onToggleLike={handleToggleLike}
            onToggleBookmark={handleToggleBookmark}
            onSubmitComment={handleSubmitComment}
            onSaveDecision={handleSaveDecision}
            onEditPost={(postToEdit) => {
              setEditingPost(postToEdit);
              setPreviousScreen('detail');
              setScreen('create');
            }}
            onDeletePost={handleDeletePost}
            onNotify={notify}
          />
        )}

        {screen === 'create' && (
          <CreatePostScreen
            currentUserId={currentUserId}
            editingPost={editingPost}
            onRequireAuth={requireAuth}
            onCancel={() => {
              setEditingPost(null);
              setScreen(previousScreen || 'home');
            }}
            onSuccess={async (postId, isEdit) => {
              setEditingPost(null);
              await refreshPosts(currentUserId);
              if (isEdit) {
                setSelectedPostId(postId);
                setScreen('detail');
              } else {
                setScreen('home');
              }
            }}
            onNotify={notify}
          />
        )}

        {(screen === 'popular' || screen === 'wishlist') && (
          <RankingWishlistScreen
            initialTab={screen === 'wishlist' ? 'wishlist' : 'ranking'}
            posts={posts}
            loading={postsLoading}
            nowMs={nowMs}
            currentUserId={currentUserId}
            onSelectPost={handleSelectPost}
            onToggleBookmark={handleToggleBookmark}
            onSaveDecision={handleSaveDecision}
            onOpenAuth={() => setScreen('onboarding')}
          />
        )}

        {screen === 'mypage' && (
          <MyPageScreen
            currentUserId={currentUserId}
            userEmail={session?.user?.email ?? null}
            profile={profile}
            posts={posts}
            monthlyStats={monthlyStats}
            userPurchaseRecords={userPurchaseRecords}
            userVotes={userVotes}
            nowMs={nowMs}
            onSelectPost={handleSelectPost}
            onOpenAuth={() => setScreen('onboarding')}
            onLogout={handleLogout}
            onProfileUpdated={async () => {
              if (currentUserId) {
                const prof = await fetchProfile(currentUserId);
                setProfile(prof);
                await refreshPosts(currentUserId);
              }
            }}
            onNotify={notify}
          />
        )}
      </div>
    </div>
  );
}
