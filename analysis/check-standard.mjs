// Offline comparison of a fresh standard-difficulty batch against earlier draws.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_CODES } from "../src/core/constants.ts";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";

const read = name => readFileSync(new URL(name + ".jsonl", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const old = ["samples", "validation", "followup"].flatMap(read)
  .map(r => r.response).filter(p => +p.d === 1);
const records = read("standard-check");
const batch = records.map(r => r.response);
const recheck = read("standard-recheck");
const hash = p => p.hash.replace(/\s/g, "");
const board = p => [...p.ind].sort((a,b) => a-b).join(",");
const family = id => [4,7,10,13,15,17,18,19,21,22].findIndex(end => id <= end);
const full = (1n << 125n) - 1n;
const mask = id => ALL_CODES.reduce((bits,c,j) => getLawFn(id)(c) ? bits | (1n << BigInt(j)) : bits, 0n);
const key = (ids, masks) => ids.map((id,i) => id + "/" + masks[i]).sort().join(";");
const signature = p => key(p.ind, p.law.map(mask));
const options = Array.from({length:23}, (_, id) =>
  id ? getCard(id).candidates.map(c => mask(c.lawId)) : []);
const count = (rows, fn) => new Set(rows.map(fn)).size;

assert.equal(records.length, 90);
assert.equal(count(records, r => r.index), 90);
assert.equal(recheck.length, 30);
assert.equal(count(recheck, r => r.index), 30);
for (const {requested, response: p} of [...records, ...recheck]) {
  const n = +p.n;
  assert.deepEqual(requested, {m:1, d:1, n});
  assert.equal(p.status, "ok");
  assert(+p.m === 1 && +p.d === 1 && hash(p).startsWith("E" + n));
  for (const a of [p.ind,p.law,p.fake,p.crypt]) assert.equal(a.length, n);
  assert(p.ind.every(id => id >= 1 && id <= 22) && p.ind.some(id => id >= 18), hash(p));
  assert.equal(count(p.ind, family), n, hash(p));
  const rules = p.law.map(getLawFn);
  const hits = skip => ALL_CODES.filter(c => rules.every((test,i) => i === skip || test(c)));
  assert.deepEqual(hits(-1).map(c => Number(c.join(""))), [Number(p.code)], hash(p));
  for (let i=0; i<n; i++) assert(hits(i).length >= 2, hash(p));
}

// For every selected rule keep the intersection that would remain without it.
// If removing it no longer changes that intersection, adding rules cannot help.
const stats = [4,5,6].map(n => {
  const prior = old.filter(p => +p.n === n);
  const fresh = batch.filter(p => +p.n === n);
  const combined = [...prior, ...fresh];
  assert.equal(fresh.length, 30);
  const retry = recheck.map(r => r.response).filter(p => +p.n === n);
  assert.equal(retry.length, 10);
  const unmatched = new Set([...combined, ...retry].map(signature));
  let solutions = 0;
  const boards = new Set();
  function visit(ids, masks, intersection, omitted) {
    const last = ids.at(-1) ?? 0;
    if (ids.length === n) {
      if (last < 18 || (intersection & (intersection-1n))) return;
      unmatched.delete(key(ids, masks));
      boards.add(ids.join(","));
      solutions++;
      return;
    }
    for (let id=last+1; id<=22-(n-ids.length)+1; id++) {
      if (family(id) === family(last) && last) continue;
      for (const option of options[id]) {
        const next = intersection & option;
        if (!next || next === intersection) continue;
        const without = omitted.map(bits => bits & option);
        if (!without.includes(next)) visit([...ids,id], [...masks,option], next, [...without,intersection]);
      }
    }
  }
  visit([], [], full, []);
  assert.equal(unmatched.size, 0, "Some observed rules fall outside the hypothesized families");
  return {prefix:"E"+n, draws:fresh.length, hashes:count(fresh,hash), boards:count(fresh,board),
    base:count(fresh,signature), added:count(combined,signature)-count(prior,signature),
    cumulative:count(combined,signature), possibleBoards:boards.size, possibleBase:solutions};
});
console.table(stats);
console.table([4,5,6].map(n => {
  const prior = [...old, ...batch].filter(p => +p.n === n);
  const current = recheck.map(r => r.response).filter(p => +p.n === n);
  const total = count([...prior, ...current], signature);
  return {prefix:"E"+n, draws:current.length, hashes:count(current,hash), boards:count(current,board),
    base:count(current,signature), added:total-count(prior,signature), cumulative:total};
}));
