import { Home, Flame, Plus, Bookmark, User } from 'lucide-react';
import type { AppScreen } from '../types/database';

interface BottomNavProps {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
}

export function BottomNav({ activeScreen, onNavigate }: BottomNavProps) {
  const isHome = activeScreen === 'home' || activeScreen === 'detail';
  const isPopular = activeScreen === 'popular';
  const isCreate = activeScreen === 'create';
  const isWishlist = activeScreen === 'wishlist';
  const isMyPage = activeScreen === 'mypage';

  return (
    <>
      {/* Mobile Bottom Fixed 5-Tab Bar (390x844 reference) */}
      <nav
        aria-label="하단 내비게이션"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EFE6DC] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-[430px] mx-auto grid grid-cols-5 items-center h-[64px] px-2">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
              isHome ? 'text-[#D65D86]' : 'text-[#8C7B7E] hover:text-[#30292B]'
            }`}
          >
            <Home size={21} strokeWidth={isHome ? 2.3 : 1.8} />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">홈</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('popular')}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
              isPopular ? 'text-[#D65D86]' : 'text-[#8C7B7E] hover:text-[#30292B]'
            }`}
          >
            <Flame size={21} strokeWidth={isPopular ? 2.3 : 1.8} />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">인기</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="flex flex-col items-center justify-center min-h-[44px] gap-0.5"
          >
            <span className="w-10 h-10 rounded-full bg-[#D65D86] text-white flex items-center justify-center shadow-sm active:scale-95 transition-transform">
              <Plus size={22} strokeWidth={2.5} />
            </span>
            <span
              className={`text-[11px] font-semibold tracking-tight whitespace-nowrap ${
                isCreate ? 'text-[#D65D86]' : 'text-[#D65D86]'
              }`}
            >
              등록
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('wishlist')}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
              isWishlist ? 'text-[#D65D86]' : 'text-[#8C7B7E] hover:text-[#30292B]'
            }`}
          >
            <Bookmark size={21} strokeWidth={isWishlist ? 2.3 : 1.8} />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">저장</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('mypage')}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors ${
              isMyPage ? 'text-[#D65D86]' : 'text-[#8C7B7E] hover:text-[#30292B]'
            }`}
          >
            <User size={21} strokeWidth={isMyPage ? 2.3 : 1.8} />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">MY</span>
          </button>
        </div>
      </nav>

      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="데스크톱 내비게이션"
        className="hidden md:flex fixed top-0 left-0 bottom-0 w-60 bg-white border-r border-[#EFE6DC] flex-col justify-between p-5 z-40"
      >
        <div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-left mb-8 block w-full"
          >
            <div className="text-xl font-extrabold tracking-tight text-[#30292B]">BUY OR NOT?</div>
            <div className="text-xs text-[#8C7B7E] mt-0.5">살까 말까? · 쇼핑 고민 커뮤니티</div>
          </button>

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-colors ${
                isHome
                  ? 'bg-[#F8DCE6] text-[#D65D86]'
                  : 'text-[#6A5C5F] hover:bg-[#FFF9F1] hover:text-[#30292B]'
              }`}
            >
              <Home size={20} />
              <span>홈 피드</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('popular')}
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-colors ${
                isPopular
                  ? 'bg-[#F8DCE6] text-[#D65D86]'
                  : 'text-[#6A5C5F] hover:bg-[#FFF9F1] hover:text-[#30292B]'
              }`}
            >
              <Flame size={20} />
              <span>실시간 인기 TOP 10</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('wishlist')}
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-colors ${
                isWishlist
                  ? 'bg-[#F8DCE6] text-[#D65D86]'
                  : 'text-[#6A5C5F] hover:bg-[#FFF9F1] hover:text-[#30292B]'
              }`}
            >
              <Bookmark size={20} />
              <span>내 위시리스트</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('mypage')}
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-colors ${
                isMyPage
                  ? 'bg-[#F8DCE6] text-[#D65D86]'
                  : 'text-[#6A5C5F] hover:bg-[#FFF9F1] hover:text-[#30292B]'
              }`}
            >
              <User size={20} />
              <span>마이페이지</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="w-full py-3.5 px-4 rounded-2xl bg-[#D65D86] hover:bg-[#C34E76] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
        >
          <Plus size={18} strokeWidth={2.5} />
          <span>구매 고민 등록</span>
        </button>
      </aside>
    </>
  );
}
