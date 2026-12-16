// Offline test of the families inferred from the first 413 hard-mode records.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_CODES } from "../src/core/constants.ts";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";

const read = name => readFileSync(new URL(name + ".jsonl", import.meta.url), "utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line));
const prior = ["samples","validation","followup"].flatMap(read)
  .map(r => r.response).filter(p => +p.d === 2);
const first = read("hard-check");
const second = read("hard-recheck");
const records = [...first, ...second];
const batch = records.map(r => r.response);
const hash = p => p.hash.replace(/\s/g, "");
const board = p => [...p.ind].sort((a,b) => a-b).join(",");
const base = p => p.ind.map((id,i) => id + "/" + mask(p.law[i])).sort().join(";");
const distinct = (rows, key) => [...new Map(rows.map(p=>[key(p),p])).values()];
const count = (rows, key) => distinct(rows,key).length;
const ids = Array.from({length:48}, (_,i)=>i+1);
const families = [
  [1,2,3,4], [5,6,7], [8,9,10], [11,12,13], [14,15], [16,17], [20,21],
  [26,27], [28,29,30], [31,32], [34,35], [37,38], [39,40,41], [43,44], [45,46,47]
];
const mask = id => {
  const fn = getLawFn(id);
  return ALL_CODES.reduce((v,c,k) => fn(c) ? v | (1n << BigInt(k)) : v, 0n);
};
// Can each proposed high-card pair coexist in a valid four-card puzzle?
// Only this pair is allowed to break the family hypothesis.
const full = (1n << 125n) - 1n;
const masks = new Map(ids.map(id => [id, getCard(id).candidates.map(c => mask(c.lawId))]));
function witness(a,b) {
  const compatible = (x,y) => x !== y && !families.some(g => g.includes(x) && g.includes(y));
  const rest = ids.filter(id => compatible(a,id) && compatible(b,id));
  const options = [];
  for(const c of rest) for(const d of rest){
    if(c>=d||!compatible(c,d)) continue;
    for(const mc of masks.get(c))for(const md of masks.get(d)) options.push([mc,md,c,d]);
  }
  for (const ma of masks.get(a)) for(const mb of masks.get(b)){
    const ab=ma & mb;
    if(!ab || ab===ma || ab===mb)continue;
    for(const [mc,md,c,d] of options){
      const hit=ab & mc & md;
      if(!hit || (hit & (hit-1n)))continue;
      if([mb&mc&md,ma&mc&md,ab&md,ab&mc].every(x=>x!==hit))return [a,b,c,d];
    }
  }
  return null;
}
const together = (p,a,b) => p.ind.includes(a) && p.ind.includes(b);
for (const draws of [first, second]) {
  assert.equal(draws.length, 150);
  assert.equal(new Set(draws.map(r=>r.index)).size, 150);
}
for (const {requested, response:p} of records) {
  const n = +p.n;
  assert.deepEqual(requested, {m:1,d:2,n});
  assert.equal(p.status, "ok");
  assert(+p.m === 1 && +p.d === 2 && hash(p).startsWith("F"+n));
  assert.equal(parseInt(hash(p).slice(2),36), +p.idPartie);
  assert(Number.isInteger(p.color) && Number.isInteger(p.par), hash(p));
  for (const a of [p.ind,p.law,p.crypt,p.fake]) {
    assert.equal(a.length,n);
    assert(a.every(Number.isInteger), hash(p));
  }
  assert(p.ind.every((id,i)=>masks.get(id).includes(mask(p.law[i]))), hash(p));
  const rules = p.law.map(getLawFn);
  const hits = skip => ALL_CODES.filter(c => rules.every((test,i) => i === skip || test(c)));
  assert.deepEqual(hits(-1).map(c => Number(c.join(""))), [Number(p.code)], hash(p));
  for (let i=0; i<n; i++) assert(hits(i).length >= 2, hash(p));
}
const current = second.map(r=>r.response);
const previous = [...prior,...first.map(r=>r.response)];
const combined = [...previous,...current];
const boards = distinct(combined, board);
const pairCount = (a,b) => boards.filter(p=>together(p,a,b)).length;
function summarize(earlier, draws, n) {
  const old = earlier.filter(p=>+p.n===n);
  const fresh = draws.map(r=>r.response).filter(p=>+p.n===n);
  const total = [...old,...fresh];
  assert.equal(fresh.length,50);
  const low = fresh.map(p=>p.ind.filter(id=>id<=22).length);
  return {prefix:"F"+n, draws:fresh.length, hashes:count(fresh,hash), boards:count(fresh,board),
    addedBoards:count(total,board)-count(old,board),
    base:count(fresh,base), added:count(total,base)-count(old,base), cumulative:count(total,base),
    zeroLow:low.filter(x=>x===0).length, oneLow:low.filter(x=>x===1).length, twoLow:low.filter(x=>x===2).length};
}
for (const [earlier,draws] of [[prior,first],[previous,second]]) {
  console.log(draws[0].source);
  console.table([4,5,6].map(n=>summarize(earlier,draws,n)));
}
console.log("All hard draws", combined.length, "hashes", count(combined,hash),
  "boards", boards.length, "base puzzles", count(combined,base));
console.log("Pool exceptions", combined.filter(p=>p.ind.filter(id=>id<=22).length>2 ||
  !p.ind.some(id=>id>=26)).map(hash));
console.log("Fake exceptions", batch.filter(p=>p.fake.some(id=>id<1||id>25) ||
  new Set([...p.ind,...p.fake]).size!==2*p.n).map(hash));
for (const g of families) {
  const repeats = p => p.ind.filter(id=>g.includes(id)).length>1;
  console.log("Family",g.join(","),"second batch hits",current.filter(p=>p.ind.some(id=>g.includes(id))).length,
    "new exceptions",current.filter(repeats).map(hash),"prior exceptions",previous.filter(repeats).map(hash));
}
for (const g of families.filter(g=>g[0]>=26)) {
  for (const a of g) for (const b of g) if (a<b) {
    console.log("Pair",a,b,"found",pairCount(a,b),"local witness",witness(a,b));
  }
}
console.log("Adjacent pairs in 23-48, distinct boards",
  ids.filter(id=>id>=23&&id<48).map(id=>[id,id+1,pairCount(id,id+1)]));
const missing = [];
for (let a=23; a<48; a++) for (let b=a+1; b<=48; b++) {
  if (!pairCount(a,b) && !families.some(g=>g.includes(a) && g.includes(b))) missing.push([a,b]);
  if (pairCount(a,b) && !previous.some(p=>together(p,a,b))) {
    console.log("First observed", a,b,current.filter(p=>together(p,a,b)).map(hash));
  }
}
console.log("Other pairs not yet observed", missing);
