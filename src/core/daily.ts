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

// 与 L1 题号共用配置编码，首页和往期挑战固定经典、标准、六卡。
const DAILY_CONFIG = "B6";

export function dailyHash(day: number) {
  return dailyHashForDate(challengeDate(day));
}

export function dailyHashForDate(date: string) {
  return "D1" + DAILY_CONFIG + date.replaceAll("-", "");
}

export function parseDailyHash(hash: string) {
  // 回验日期，避免 2 月 30 日等日期被自动进位。
  const match = /^D1[A-I][456](\d{4})(\d{2})(\d{2})$/.exec(hash);
  if (!match) return null;
  const [, year, month, date] = match;
  const day = Date.UTC(+year, +month - 1, +date) / DAY;
  return day >= 0 && challengeDate(day) === `${year}-${month}-${date}` ? day : null;
}

const STORAGE_KEY = "turing-machine-daily-solved";

function completedChallenges() {
  const completed = new Map<string, number>();
  try {
    const entries: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(entries)) return completed;
    for (const entry of entries) {
      if (typeof entry !== "string") continue;
      const day = parseDailyHash(entry);
      if (day !== null) completed.set(entry, day);
    }
  } catch {
    // 存储不可用时仍可参加挑战。
  }
  return completed;
}

export function completeDaily(hash: string) {
  const day = parseDailyHash(hash);
  if (day === null) return;
  const completed = completedChallenges();
  completed.set(hash, day);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...completed.keys()]));
  } catch {
    // 写入失败不影响本局结算。
  }
}

export function dailyProgress(day: number) {
  const completed = completedChallenges();
  const solved = completed.has(dailyHash(day));
  // 完成状态按题号区分，连续天数按日期去重。
  const days = new Set(completed.values());
  let streak = 0;
  const end = days.has(day) ? day : day - 1;
  while (days.has(end - streak)) streak++;
  return { solved, streak };
}
