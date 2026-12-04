export function formatKRW(amount: number | null | undefined): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `${Math.round(safe).toLocaleString('ko-KR')}원`;
}

export function formatCountdown(deadlineIso: string, nowMs: number = Date.now()): {
  expired: boolean;
  label: string;
  compactLabel: string;
} {
  const target = new Date(deadlineIso).getTime();
  if (Number.isNaN(target)) {
    return { expired: true, label: '투표 마감', compactLabel: '마감' };
  }
  const diff = target - nowMs;
  if (diff <= 0) {
    return { expired: true, label: '투표 마감', compactLabel: '마감' };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');

  if (days >= 1) {
    return {
      expired: false,
      label: `${days}일 ${pad(hours)}:${pad(minutes)} 남음`,
      compactLabel: `${days}일 ${hours}시간 남음`,
    };
  }
  return {
    expired: false,
    label: `${pad(hours)}:${pad(minutes)}:${pad(seconds)} 남음`,
    compactLabel: `${pad(hours)}:${pad(minutes)} 남음`,
  };
}

export function formatRelativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSec < 60) return '방금 전';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}일 전`;
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

export function formatDeadlineKorean(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const rawHours = date.getHours();
  const period = rawHours < 12 ? '오전' : '오후';
  const displayHour = rawHours % 12 === 0 ? 12 : rawHours % 12;
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd} ${period} ${displayHour}:${min} 자동 마감`;
}

export function sanitizeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function calculateVotePercentages(votesA: number, votesB: number): {
  total: number;
  pctA: number;
  pctB: number;
} {
  const safeA = Math.max(0, Number(votesA) || 0);
  const safeB = Math.max(0, Number(votesB) || 0);
  const total = safeA + safeB;
  if (total === 0) {
    return { total: 0, pctA: 0, pctB: 0 };
  }
  const pctA = Math.round((safeA / total) * 100);
  const pctB = 100 - pctA;
  return { total, pctA, pctB };
}

export function normalizeMonthKey(rawMonth: string): string {
  // Handles 'YYYY-MM', 'YYYY-MM-DD', or ISO timestamp
  const match = String(rawMonth).match(/^(\d{4})-(\d{2})/);
  if (match) {
    return `${match[1]}-${match[2]}`;
  }
  const d = new Date(rawMonth);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return rawMonth;
}
