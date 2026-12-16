const DAY = 86_400_000;
// 北京时间 UTC+8，在 04:00 切日，相当于把 UTC 时间向前拨 4 小时后取日期。
const OFFSET = 4 * 3_600_000;

export function challengeDay(now = Date.now()) {
  return Math.floor((now + OFFSET) / DAY);
}

export function nextChallengeAt(day: number) {
  return (day + 1) * DAY - OFFSET;
}

export function challengeDate(day: number) {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

// D1 固定日期与第一版生成规则。链接跨日后仍指向原题。
export function dailyHash(day: number) {
  return dailyHashForDate(challengeDate(day));
}

export function dailyHashForDate(date: string) {
  return "D1" + date.replaceAll("-", "");
}

export function parseDailyHash(hash: string) {
  const match = /^D1(\d{4})(\d{2})(\d{2})$/.exec(hash);
  if (!match) return null;
  const day = Date.UTC(+match[1], +match[2] - 1, +match[3]) / DAY;
  return day >= 0 && dailyHash(day) === hash ? day : null;
}

const STORAGE_KEY = "turing-machine-daily-solved";

function completedDays(): Set<number> {
  try {
    const days: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (Array.isArray(days)) return new Set(days.filter(Number.isSafeInteger));
  } catch {
    // 存储不可用时仍可参加挑战。
  }
  return new Set();
}

export function completeDaily(day: number) {
  const days = completedDays();
  days.add(day);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...days]));
  } catch {
    // 写入失败不影响本局结算。
  }
}

export function dailyProgress(day: number) {
  const days = completedDays();
  const solved = days.has(day);
  // 今天尚未完成时，保留截至昨天的连续记录。
  let streak = 0;
  const end = solved ? day : day - 1;
  while (days.has(end - streak)) streak++;
  return { solved, streak };
}
