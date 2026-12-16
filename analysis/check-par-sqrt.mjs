// Offline PAR hypothesis check. Run from the repository root with Node 24.
// No answer, selected law, difficulty, or fitted card weights enter the score.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_CODES } from "../src/core/constants.ts";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";

const read = name => readFileSync(new URL(name + ".jsonl", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const key = ids => [...ids].sort((a,b) => a-b).join(",");
const hash = id => id.replace(/\s/g, "");
const rules = Array.from({length:49}, (_,i) => i === 0 ? [] :
  getCard(i).candidates.map(({lawId}) => ALL_CODES.map(code => getLawFn(lawId)(code)))
    .filter(bits => bits.filter(Boolean).length >= 4));

function compatible(x,y) {
  return x.some((b,j) => b && y[j]) && x.some((b,j) => b && !y[j]) &&
    x.some((b,j) => !b && y[j]);
}

// Scoring only. Two complementary rules cannot both be true in a puzzle.
function keepAgainst(x,other,allowComplement) {
  if (other.some(y => compatible(x,y))) return true;
  return allowComplement && !other.some(y => x.every((b,j) => b === y[j])) &&
    other.some(y => x.every((b,j) => b !== y[j]));
}
function counts(ids,allowComplement) {
  return ids.map(i => {
    const k = rules[i].length;
    const r = rules[i].filter(x => ids.every(j => i === j ||
      keepAgainst(x,rules[j],allowComplement))).length;
    assert(r > 0);
    return {k,r};
  });
}
const score = (cards,w=0.2) => cards.reduce((s,{k,r}) =>
  s + Math.sqrt((r-1) + w*(k-r)),0);
const par = (cards,w) => Math.ceil(score(cards,w));
function measure(p) {
  const normal = counts(p.ind,false);
  const cards = counts(p.ind,true);
  return {hash:hash(p.hash),ids:key(p.ind),cards,official:p.par,
    plain:par(normal),sqrt:par(cards)};
}
const past = new Map();
for (const file of ["samples","validation","followup","easy-check","standard-check",
  "standard-recheck","hard-check","hard-recheck","par-wizard-check","par-extra-check",
  "par-random-check"]) {
  for (const {response:p} of read(file)) {
    const k = key(p.ind);
    if (past.has(k)) assert.equal(past.get(k).official,p.par);
    else past.set(k,measure(p));
  }
}
const history = [...past.values()];
assert.equal(history.length,1570);
const plan = new Map(read("par-sqrt-plan").map(row => [row.i,row]));
const attempts = read("par-sqrt-check");
const seen = new Set(past.keys());
const fresh = [];
function verify(p) {
  assert.equal(p.status,"ok");
  assert.equal(+p.m,0);
  assert.equal(+p.n,p.ind.length);
  const laws = p.law.map(getLawFn);
  const answers = skip => ALL_CODES.filter(c => laws.every((test,h) => h===skip || test(c)));
  assert.deepEqual(answers(-1).map(c => +c.join("")),[+p.code]);
  for (const k of p.ind.keys()) assert(answers(k).length > 1);
}
for (const {i,j,requested,options,wizard,response:p} of attempts) {
  const test = plan.get(i).tests[j];
  assert.deepEqual(test.cards,requested.cards);
  if (!p) continue;
  assert.equal(options.status,"ok");
  assert(options.c.includes(test.cards.at(-1)));
  assert.equal(wizard.status,"ok");
  assert.equal(hash(p.hash),hash(wizard.h));
  verify(p);
  const row = measure(p);
  assert.equal(row.ids,key(test.cards));
  assert(!seen.has(row.ids));
  seen.add(row.ids);
  assert.equal(test.sqrt,row.sqrt);
  assert.equal(test.normal,row.plain);
  fresh.push({...row,special:test.special,alt:test.alt,group:test.group});
}
const random = [];
for (const {requested,response:p,fresh:isNew} of read("par-sqrt-random")) {
  verify(p);
  assert.deepEqual(requested,{n:+p.n,d:+p.d,m:+p.m});
  const row = measure(p);
  assert.equal(isNew,!seen.has(row.ids));
  if (!isNew) continue;
  seen.add(row.ids);
  random.push(row);
}
function stats(label,rows) {
  return {label,n:rows.length,plain:rows.filter(r=>r.plain===r.official).length,
    sqrt:rows.filter(r=>r.sqrt===r.official).length};
}
console.table([stats("history",history),
  stats("no exclusions",history.filter(a=>a.cards.every(c=>c.k===c.r))),
  ...Object.entries(Object.groupBy(fresh,r=>r.group)).map(([k,rows])=>stats(k,rows)),
  stats("wizard",fresh),stats("random n=6",random)]);
console.log({attempts:attempts.length,valid:fresh.length,
  differentFromBoth:fresh.filter(a=>a.sqrt!==a.alt && a.sqrt!==a.special).length});
console.table([...history,...fresh,...random].filter(r=>r.official!==r.sqrt));
console.table([0,0.1,0.19,0.2,0.21,0.25,1].map(w=>({
  w,history:history.filter(r=>par(r.cards,w)===r.official).length
})));

// For a fixed counting rule, the raw score is monotone in the discount.
// A reported integer y requires y - 1 < score <= y.
function boundary(cards,target) {
  let low = 0, high = 1;
  for (let i=0;i<50;i++) {
    const mid = (low+high)/2;
    if (score(cards,mid) <= target) low = mid;
    else high = mid;
  }
  return low;
}
console.log("Historical weight interval",{
  lowerExclusive:Math.max(...history.map(r=>boundary(r.cards,r.official-1))),
  upperInclusive:Math.min(...history.map(r=>boundary(r.cards,r.official))),
});
