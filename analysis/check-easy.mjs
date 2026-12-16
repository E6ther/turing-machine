// Offline check. Keep this batch separate from the data used to infer the six families.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_CODES } from "../src/core/constants.ts";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";

const read = name => readFileSync(new URL(name + ".jsonl", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const prior = ["samples", "validation", "followup"].flatMap(read)
  .map(r => r.response).filter(p => +p.d === 0);
const batch = read("easy-check");
const family = id => [4, 7, 10, 13, 15, 17].findIndex(end => id <= end);
const board = p => [...p.ind].sort((a,b) => a-b).join(",");
const hash = p => p.hash.replace(/\s/g, "");
// Some law IDs are aliases. Compare the 125 outcomes together with the card ID.
const truth = id => ALL_CODES.map(c => +getLawFn(id)(c)).join("");
const signature = p => p.ind.map((id,i) => id + "/" + truth(p.law[i])).sort().join(";");

assert.equal(batch.length, 60);
assert.equal(new Set(batch.map(r => r.index)).size, 60);
for (const {requested, response: p} of batch) {
  const n = +p.n;
  assert.deepEqual(requested, {m:1, d:0, n});
  assert.equal(p.status, "ok");
  assert.equal(+p.m, 1);
  assert.equal(+p.d, 0);
  assert(hash(p).startsWith("D" + n));
  for (const a of [p.ind, p.law, p.crypt, p.fake]) assert.equal(a.length, n);
  assert(p.ind.every(id => id >= 1 && id <= 17), hash(p));
  assert.equal(new Set(p.ind.map(family)).size, n, hash(p));
  assert(p.ind.every((id,i) => getCard(id).candidates.some(c => truth(c.lawId) === truth(p.law[i]))), hash(p));
  const rules = p.law.map(getLawFn);
  const matches = omit => ALL_CODES.filter(code => rules.every((test,i) => i === omit || test(code)));
  assert.deepEqual(matches(-1).map(c => Number(c.join(""))), [Number(p.code)], hash(p));
  for (let i=0; i<n; i++) assert(matches(i).length >= 2, hash(p));
}

const stats = [4,5,6].map(n => {
  const rows = batch.map(r => r.response).filter(p => +p.n === n);
  assert.equal(rows.length, 20);
  const before = new Set(prior.filter(p => +p.n === n).map(signature));
  const current = new Set(rows.map(signature));
  const added = [...current].filter(k => !before.has(k)).length;
  return {prefix:"D" + n, draws:rows.length, hashes:new Set(rows.map(hash)).size,
    boards:new Set(rows.map(board)).size, base:current.size, previous:before.size,
    added, cumulative:before.size + added};
});
console.table(stats);

// For six verifiers, choose one card per family. Group passwords by which
// candidates they satisfy. Omitting a card must make a singleton non-unique.
const families = [[1,2,3,4],[5,6,7],[8,9,10],[11,12,13],[14,15],[16,17]];
const boards = families.reduce((sets, family) =>
  sets.flatMap(ids => family.map(id => [...ids,id])), [[]]);
const possible = new Set();
for (const ind of boards) {
  const options = ind.map(id => getCard(id).candidates.map(c => c.lawId));
  const rows = ALL_CODES.map(code => options.map(ids => {
    const active = ids.filter(id => getLawFn(id)(code));
    assert(active.length <= 1);
    return active[0];
  }));
  for (const law of rows) {
    if (law.includes(undefined)) continue;
    const same = (other, skip) => law.every((id,i) => i === skip || id === other[i]);
    if (rows.some(other => other !== law && same(other,-1))) continue;
    if (law.every((_,i) => rows.some(other => other !== law && same(other,i)))) {
      possible.add(signature({ind,law}));
    }
  }
}
const observed = new Set([...prior, ...batch.map(r => r.response)]
  .filter(p => +p.n === 6).map(signature));
assert.deepEqual(observed, possible);
console.log({candidateBoards: boards.length, validSix: possible.size, observedSix: observed.size});
