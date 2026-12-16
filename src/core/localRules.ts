import { ALL_CODES } from "./constants";
import { getCard } from "./criteriaCards";
import { getLawFn } from "./lawMap";

// 每一位表示一个三位密码，交集就是同时满足多条规则的所有密码。
export const ALL_MASK = (1n << BigInt(ALL_CODES.length)) - 1n;

function buildRules(id: number) {
  return getCard(id)!.candidates.map(({ lawId }) => {
    const test = getLawFn(lawId);
    let mask = 0n;
    let count = 0;
    ALL_CODES.forEach((code, i) => {
      if (test(code)) {
        mask |= 1n << BigInt(i);
        count++;
      }
    });
    return { lawId, mask, count };
  }).filter(rule => rule.count >= 4);
}

const cache = new Map<number, ReturnType<typeof buildRules>>();

export function rulesFor(id: number) {
  if (!cache.has(id)) cache.set(id, buildRules(id));
  return cache.get(id)!;
}

function keepForPar(mask: bigint, id: number) {
  const other = rulesFor(id);
  if (other.some(rule => {
    const both = rule.mask & mask;
    return both !== 0n && both !== mask && both !== rule.mask;
  })) return true;
  // 互补而没有等价项时仅在估分中保留。出题时始终要求真实规则交集非空。
  return other.some(rule => rule.mask === (ALL_MASK ^ mask)) &&
    !other.some(rule => rule.mask === mask);
}

export function localPar(ids: number[]) {
  let score = 0;
  for (const id of ids) {
    const rules = rulesFor(id);
    const remaining = rules.filter(({ mask }) =>
      ids.every(other => id === other || keepForPar(mask, other))).length;
    score += Math.sqrt(remaining - 1 + (rules.length - remaining) / 5);
  }
  return Math.ceil(score);
}
