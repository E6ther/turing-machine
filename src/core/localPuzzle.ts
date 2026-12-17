import { ALL_CODES } from "./constants";
import { challengeDay, parseDailyHash } from "./daily";
import { ALL_MASK, localPar, rulesFor } from "./localRules";
import { resolveProblem } from "./machine";
import { LOCAL_SEEDS, localHash, normalizeHash, parseLocalHash } from "./puzzleLink";
import type { Code, GameSettings, Problem } from "./types";

// L1 的顺序和随机数序列决定旧分享链接的内容。修改生成规则时需保留此版本。
const FAMILY_ENDS = [4, 7, 10, 13, 15, 17, 18, 19, 21, 22, 23, 24, 25, 27, 30, 32, 33, 35, 36, 38, 41, 42, 44, 47, 48];
const cards = Array.from({ length: 48 }, (_, i) => ({
  id: i + 1, family: FAMILY_ENDS.findIndex(end => i + 1 <= end),
}));

type Draw = (size: number) => number;
type Choice = { id: number; lawId: number };
type Solution = { choices: Choice[]; code: Code };

// Mulberry32 + Fisher-Yates，避免随机排序在不同浏览器中产生不同结果。
function generator(seed: number): Draw {
  // 八位 base36 种子可能超过 32 位，先混入高位，避免被位运算直接截掉。
  seed ^= Math.imul(Math.floor(seed / 2 ** 32), 0x9e3779b1);
  return size => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return Math.floor(((x ^ (x >>> 14)) >>> 0) * size / 4294967296);
  };
}

function shuffle<T>(items: T[], draw: Draw) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = draw(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 简单六卡穷举小题池。其余配置按种子打乱卡片和规则，找到一个解就停止。
function search(d: number, n: number, draw?: Draw) {
  const minimum = [1, 18, 26][d];
  const pool = cards.slice(0, [17, 22, 48][d]);
  const deck = (draw ? shuffle(pool, draw) : pool).map(card => {
    // 除答案外，还必须能容纳另外 n-1 张卡各自独立排除的密码。
    const options = rulesFor(card.id).filter(rule => rule.count >= n);
    return { ...card, options: draw ? shuffle(options, draw) : options };
  });
  const chosen: Choice[] = [];
  const found: Solution[] = [];
  const easySix = d === 0 && n === 6;

  function visit(start: number, live: bigint, omitted: bigint[], families: number, repeated: boolean) {
    const left = n - chosen.length;
    for (let i = start; i <= deck.length - left; i++) {
      const { id, family, options } = deck[i];
      const bit = 1 << family;
      const duplicate = (families & bit) !== 0;
      if (duplicate && (!easySix || repeated)) continue;
      // 简单六卡至少五类，避免同一颜色重复比较大小。
      if (duplicate && family === 0 && chosen.some(c =>
        c.id <= 4 && (c.id <= 2) === (id <= 2))) continue;
      if (d === 2 && id <= 22 && chosen.filter(c => c.id <= 22).length >= 2) continue;
      if (left === 1 && id < minimum && !chosen.some(c => c.id >= minimum)) continue;

      for (const { mask, lawId } of options) {
        const next = live & mask;
        if (!next || next === live) continue;
        const unique = (next & (next - 1n)) === 0n;
        if (unique !== (left === 1)) continue;
        // omitted[j] 是去掉第 j 条规则后的交集。相等意味着冗余，之后也无法补救。
        const without = omitted.map(m => m & mask);
        if (without.includes(next)) continue;
        chosen.push({ id, lawId });
        if (unique) {
          const code = ALL_CODES[next.toString(2).length - 1];
          found.push({ choices: [...chosen], code });
        } else {
          visit(i + 1, next, [...without, live], families | bit, repeated || duplicate);
        }
        chosen.pop();
        if (draw && found.length) return;
      }
    }
  }
  visit(0, ALL_MASK, [], 0, false);
  return found;
}

let easySixPool: Solution[] | undefined;

export function localProblem(input: string): Problem {
  const hash = normalizeHash(input);
  const settings = parseLocalHash(hash);
  if (!settings) throw new Error("题号格式不正确，请输入本地题号或每日挑战题号。");
  const day = parseDailyHash(hash);
  if (day !== null && day > challengeDay()) throw new Error("该日期的每日挑战尚未开放，请于当天北京时间凌晨 4 点后再试。");
  const { m, d, n, seed } = settings;
  const draw = generator(seed);
  let solution: Solution;
  if (d === 0 && n === 6) {
    easySixPool ??= search(d, n);
    solution = easySixPool[draw(easySixPool.length)];
  } else {
    [solution] = search(d, n, draw);
  }
  if (!solution) throw new Error("未找到符合条件的本地题目");
  // 先固定真实规则和字母顺序，再添加模式差异。噩梦模式由游戏面板排序隐藏对应关系。
  const choices = shuffle(solution.choices, draw);
  const ind = choices.map(c => c.id);
  const fake = m === 1
    ? shuffle(cards.slice(0, 25).map(c => c.id).filter(id => !ind.includes(id)), draw).slice(0, n)
    : undefined;
  return resolveProblem({
    hash, ind, fake, lawIds: choices.map(c => c.lawId),
    secretCode: [...solution.code], par: localPar(ind),
  });
}

// 简单六卡的小题池中，颜色互换、数字反转后规则相同的卡组视为同一组。
function boardTransforms() {
  const key = (masks: bigint[]) => masks.sort().join(",");
  const easy = cards.slice(0, 17);
  const byRules = new Map(easy.map(({ id }) => [key(rulesFor(id).map(r => r.mask)), id]));
  const transforms: number[][] = [];
  for (const order of ["012", "021", "102", "120", "201", "210"]) {
    for (const reverse of [false, true]) {
      const bits = ALL_CODES.map(code => {
        const index = [...order].reduce((n, pos) => n * 5 + code[+pos] - 1, 0);
        return 1n << BigInt(reverse ? 124 - index : index);
      });
      transforms.push(easy.map(({ id }) => {
        const masks = rulesFor(id).map(({ mask }) => bits.reduce((out, bit, i) =>
          mask & (1n << BigInt(i)) ? out | bit : out, 0n));
        return byRules.get(key(masks)) ?? 0;
      }));
    }
  }
  return transforms;
}

let transforms: number[][] | undefined;
function pattern(ind: number[]) {
  transforms ??= boardTransforms();
  const board = transforms.map(map => ind.map(id => map[id - 1]))
    .filter(ids => !ids.includes(0)).map(ids => ids.sort((a, b) => a - b).join(",")).sort()[0];
  const families = ind.map(id => cards[id - 1].family);
  const repeat = families.find((f, i) => families.indexOf(f) !== i) ?? -1;
  return repeat + ":" + board;
}

export function newLocalProblem(settings: GameSettings) {
  const pick = () => localProblem(localHash(settings, Math.floor(Math.random() * LOCAL_SEEDS)));
  const first = pick();
  if (settings.d !== 0 || settings.n !== 6) return first;

  // 历史只影响选哪个题号，按题号还原时不读写历史。
  const key = "turing-machine-recent-easy-six";
  let recent: string[] = [];
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    if (Array.isArray(saved)) recent = saved.filter(s => typeof s === "string").slice(-10);
  } catch {
    // 记录损坏时从本局重新开始统计。
  }
  const penalty = (tag: string) => recent.includes(tag) ? 2 :
    recent.at(-1)?.split(":")[0] === tag.split(":")[0] ? 1 : 0;
  let result = first;
  let tag = pattern(first.ind);
  if (penalty(tag)) {
    const second = pick();
    const other = pattern(second.ind);
    if (penalty(other) < penalty(tag)) {
      result = second;
      tag = other;
    }
  }
  try {
    window.localStorage.setItem(key, JSON.stringify([...recent.slice(-9), tag]));
  } catch {
    // 无法持久化偏好不影响本局。
  }
  return result;
}
