// Node 24, offline. Compare frozen predictions with wizard-selected boards.
// Test data include answers and physical card IDs. They are not game assets.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_CODES } from "../src/core/constants.ts";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";

const read = name => readFileSync(new URL(name + ".jsonl", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const key = ids => [...ids].sort((a, b) => a - b).join(",");
const hash = h => h.replace(/\s/g, "");
const previous = ["samples","validation","followup","easy-check","standard-check",
  "standard-recheck","hard-check","hard-recheck"].flatMap(read);
const known = new Map(previous.map(({response:p}) => [key(p.ind), p]));
const firstPlan = read("par-wizard-predictions");
const extraPlan = read("par-extra-predictions");
const offset = firstPlan.length;
const shift = row => ({...row,index:row.index+offset});
const plan = [...firstPlan,...extraPlan.map(shift)];
const results = [...read("par-wizard-check"),...read("par-extra-check").map(shift)];
const missing = read("par-wizard-unavailable");
const failed = read("par-extra-unavailable").map(shift);
const rules = Array.from({length: 49}, (_, id) => id === 0 ? [] :
  getCard(id).candidates.map(({lawId}) => ALL_CODES.map(getLawFn(lawId)))
    .filter(row => row.filter(Boolean).length >= 4));

function compatible(a,b) {
  return a.some((v,i) => v && b[i]) && a.some((v,i) => v && !b[i]) &&
    b.some((v,i) => v && !a[i]);
}

// One pass, always using the original options on the other card.
function predict(ids) {
  const n = ids.length;
  const counts = ids.map(id => {
    const k = rules[id].length;
    const r = rules[id].filter(rule => ids.every(j => j === id ||
      rules[j].some(other => compatible(rule,other)))).length;
    assert(r > 0);
    const adjusted = id === 27 && (ids.includes(2) || ids.includes(3)) ? 3 : r;
    return {k,r,adjusted};
  });
  const score = fn => Math.max(5,n,Math.ceil(counts.reduce((s,c) => s + fn(c),0) - 1e-9));
  const log = Math.log2;
  const ratio = (k,r) => 0.11944 + 0.16868*log(k) + 0.32989*log(r)
    + 0.04382*k + 0.06492*r + 0.17198*r/k;
  const alt = (k,r) => 0.22383 + 0.16433*log(k) + 0.37530*log(r)
    + 0.03610*k + 0.06028*r + 0.04378*Number(k === r);
  const base = score(({k,r}) => ({2:0.5,3:0.62,4:0.70,6:0.89,9:1.23})[k] + log(r)/2);
  return {
    signature: counts.map(({k,r}) => String(k) + r).sort().join(","),
    old: Math.max(ids.some(i => i > 22) ? 7 : 0,base), base,
    ratio: score(({k,r}) => ratio(k,r)),
    special: score(({k,adjusted}) => ratio(k,adjusted)),
    alt: score(({k,adjusted}) => alt(k,adjusted)),
  };
}

const historical = [...known.values()].map(p => ({...predict(p.ind),par:p.par}));
const priorSignatures = new Set(historical.map(p => p.signature));
assert.equal(known.size,1405);
assert.equal(new Set(plan.map(p => key(p.cards))).size,plan.length);
const indexed = new Map(plan.map(p => [p.index,p]));
assert.equal(indexed.size,plan.length);
const processed = [...results,...missing,...failed].map(x => x.index);
assert.equal(new Set(processed).size,processed.length);
assert.equal(processed.length,plan.length);
for (const row of plan) {
  assert.equal(known.has(key(row.cards)),row.group === "repeat");
  if (row.index > offset) assert(!row.cards.includes(27));
  if (row.group === "contrast") {
    assert(row.fresh);
    assert.notEqual(row.ratio,row.alt);
  }
  if (row.group === "special") assert.notEqual(row.ratio,row.special);
  if (row.group === "compete") assert.notEqual(row.special,row.alt);
  if (row.group === "boundary") assert.notEqual(row.base,row.ratio);
  if (row.group === "mirror") {
    const original = indexed.get(row.paired);
    assert.equal(original.group,"special");
    assert.equal(key(original.cards.map(id => id === 2 || id === 3 ? 4 : id)), key(row.cards));
    assert.equal(original.signature,row.signature);
    assert.equal(original.ratio,row.ratio);
  }
  for (const [field,value] of Object.entries(predict(row.cards))) {
    assert.equal(row[field], value, row.index + " " + field);
  }
  assert.equal(row.fresh,!priorSignatures.has(row.signature));
}
for (const {index,chosen,requested,options} of missing) {
  assert.deepEqual([...chosen,requested],indexed.get(index).cards);
  assert.equal(options.status,"ok");
  assert(!options.c.includes(requested));
}
for (const {index,requested,wizard} of failed) {
  assert.deepEqual(requested.cards,indexed.get(index).cards);
  assert.equal(wizard.status,"bad");
}
function verify(p,cards) {
  assert.equal(p.status,"ok");
  assert.equal(+p.m,0);
  assert.equal(+p.n,cards.length);
  assert.equal(+p.d, cards.some(x => x > 22) ? 2 : cards.some(x => x > 17) ? 1 : 0);
  assert.equal(key(p.ind),key(cards));
  assert(Number.isInteger(p.par));
  assert.equal(p.crypt.length,p.ind.length);
  const tests = p.law.map(getLawFn);
  assert.equal(tests.length,p.ind.length);
  for (const [i,id] of p.ind.entries()) {
    assert(rules[id].some(mask=>ALL_CODES.every((code,j)=>mask[j]===tests[i](code))));
  }
  const solutions = skip => ALL_CODES.filter(code =>
    tests.every((test,i) => i === skip || test(code)));
  assert.deepEqual(solutions(-1).map(c => Number(c.join(""))),[+p.code]);
  for (const i of p.ind.keys()) assert(solutions(i).length > 1);
}
const rows = results.map(({index,at,requested,wizard,response:p}) => {
  const row = indexed.get(index);
  if (index > offset) assert(Date.parse(row.at) <= Date.parse(at));
  assert.deepEqual(requested,{n:row.cards.length,cards:row.cards,mode:"normal"});
  assert.equal(wizard.status,"ok");
  assert.equal(hash(p.hash),hash(wizard.h));
  verify(p,row.cards);
  if (row.group === "repeat") assert.equal(p.par,known.get(key(p.ind)).par);
  return {...row,hash:hash(p.hash),par:p.par};
});
const used = new Set([...known.keys(),...plan.map(r=>key(r.cards)),"2,18,25,42"]);
const random = read("par-random-check").map(({requested,split,response:p}) => {
  verify(p,p.ind);
  assert.deepEqual(requested,{m:+p.m,d:+p.d,n:+p.n});
  const k = key(p.ind);
  if (+p.d===0) assert.equal(known.get(k).par,p.par);
  assert.equal(split,+p.d===0 ? "repeat" : used.has(k) ? "duplicate" :
    p.ind.includes(27) ? "excluded 27" : "accepted");
  used.add(k);
  const estimates = predict(p.ind);
  return {...estimates,group:split,hash:hash(p.hash),par:p.par,cards:p.ind,
    fresh:!priorSignatures.has(estimates.signature)};
});
const models = ["old","base","ratio","special","alt"];
function summary(label,batch) {
  return {label,n:batch.length,...Object.fromEntries(models.map(m =>
    [m,batch.filter(row => row[m] === row.par).length]))};
}
const first = rows.filter(r=>r.index<=offset);
const extra = rows.filter(r=>r.index>offset);
const ordinary = extra.filter(r=>["easy","medium","hard"].includes(r.group));
const supplemental = random.filter(r=>r.group==="accepted");
const fresh = [...rows.filter(r=>r.group!=="repeat"),...supplemental];
const no27 = fresh.filter(r=>!r.cards.includes(27));
assert.equal(new Set(fresh.map(r=>key(r.cards))).size,fresh.length);
const breakdown = (batch,group) => Object.entries(Object.groupBy(batch,group)).sort()
  .map(([label,items])=>summary(label,items));
console.table([summary("historical",historical),
  ...breakdown(first,r=>r.group),summary("first",first)]);
console.table([...breakdown(extra,r=>r.group+"-"+r.cards.length),
  ...breakdown(random,r=>"random-"+r.group+"-"+r.cards.length),
  summary("extra ordinary",ordinary),summary("extra contrast",extra.filter(r=>r.group==="contrast")),
  summary("ordinary + random",[...ordinary,...supplemental]),
  summary("disagree without 27",no27.filter(r=>r.ratio!==r.alt)),
  summary("all new without 27",no27),summary("unseen signature",fresh.filter(r=>r.fresh)),
  summary("all new",fresh)]);
console.log("Non-27 card coverage",new Set(no27.flatMap(r=>r.cards)).size);
console.table(fresh.filter(r=>r.special!==r.par || r.alt!==r.par).map(r=>({
  hash:r.hash, cards:key(r.cards), ratio:r.ratio, special:r.special, alt:r.alt, par:r.par
})));
console.table(rows.filter(r => r.group === "mirror").map(r => {
  const before = rows.find(other => other.index === r.paired);
  return {before:before.hash, cards:key(before.cards), par:before.par,
    after:r.hash, swapped:key(r.cards), newPar:r.par, difference:before.par-r.par};
}));
console.log({planned:plan.length,unavailable:missing.length,failed:failed.length,validated:rows.length,
  random:random.length,randomNew:supplemental.length,newBoards:fresh.length});
