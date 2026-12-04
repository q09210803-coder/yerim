export type Category = '패션' | '뷰티' | '잡화' | '전자기기' | '생활용품';

export const CATEGORIES: Category[] = ['패션', '뷰티', '잡화', '전자기기', '생활용품'];

export type PollType = 'buy_or_not' | 'comparison';
export type VoteChoice = 'A' | 'B';
export type PurchaseStatus = 'pending' | 'purchased' | 'skipped';

export interface Profile {
  id: string;
  nickname: string | null;
  avatar_url: string | null;
  bio: string | null;
  interests: string[] | null;
  created_at: string;
}

export interface Post {
  id: string;
  user_id: string | null;
  title: string;
  price_krw: number;
  category: Category | string;
  description: string | null;
  image_urls: string[] | null;
  product_url: string | null;
  poll_type: PollType;
  option_a: string | null;
  option_b: string | null;
  option_b_price_krw: number | null;
  option_b_image_url: string | null;
  deadline: string;
  is_demo: boolean | null;
  created_at: string;
}

export interface PostStatistics {
  post_id: string;
  total_votes: number;
  votes_a: number;
  votes_b: number;
  like_count: number;
  comment_count: number;
}

export interface Vote {
  id: string;
  post_id: string;
  user_id: string;
  choice: VoteChoice;
  created_at: string;
}

export interface CommentRow {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  recommendation: VoteChoice | null;
  created_at: string;
}

export interface LikeRow {
  id: string;
  post_id: string;
  user_id: string;
  created_at: string;
}

export interface BookmarkRow {
  id: string;
  post_id: string;
  user_id: string;
  created_at: string;
}

export interface PurchaseRecord {
  id: string;
  post_id: string;
  user_id: string;
  status: PurchaseStatus;
  amount_krw: number;
  selected_option: VoteChoice | null;
  decided_at: string | null;
  created_at: string;
}

export interface MonthlyStatistic {
  user_id: string;
  month: string;
  total_spent: number;
  total_saved: number;
  purchased_count: number;
  skipped_count: number;
}

export interface EnrichedPost extends Post {
  author: Pick<Profile, 'id' | 'nickname' | 'avatar_url' | 'bio'> | null;
  stats: PostStatistics;
  userVote: VoteChoice | null;
  userLiked: boolean;
  userBookmarked: boolean;
  userPurchaseRecord: PurchaseRecord | null;
}

export interface EnrichedComment extends CommentRow {
  author: Pick<Profile, 'id' | 'nickname' | 'avatar_url'> | null;
}

export type AppScreen =
  | 'onboarding'
  | 'home'
  | 'popular'
  | 'create'
  | 'wishlist'
  | 'mypage'
  | 'detail';
