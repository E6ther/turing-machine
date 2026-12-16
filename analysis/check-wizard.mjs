// Offline verification of wizard.php candidate observations. No network requests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";
import { ALL_CODES } from "../src/core/constants.ts";

const read = name => readFileSync(new URL(name, import.meta.url), "utf8");
const {excludedByFirstCard: exclusions, examples} = JSON.parse(read("wizard-check.json"));
const sources = ["samples", "validation", "followup", "easy-check", "standard-check",
  "standard-recheck", "hard-check", "hard-recheck"];
const records = sources.flatMap(s => read(s + ".jsonl").trim().split(/\r?\n/).map(r => JSON.parse(r).response));
const ids = Array.from({length:48}, (_, i) => i+1);
const ends = [4,7,10,13,15,17,18,19,21,22,23,24,25,27,30,32,33,35,36,38,41,42,44,47,48];
const family = id => ends.findIndex(end => id <= end);
const unique = a => new Set(a).size;
const hash = p => p.hash.replace(/\s/g,"");
const board = p => [...p.ind].sort((a,b)=>a-b).join(",");
const compatible = (n, cards) => cards.every(a =>
  cards.every(b => !exclusions[n][a].includes(b)));

for (const n of [4,5,6]) {
  const extra = [];
  let within = 0;
  for (const a of ids) {
    const blocked = exclusions[n][a];
    assert(blocked.every(b => ids.includes(b) && a !== b));
    assert.equal(unique(blocked),blocked.length);
    for (const b of ids.filter(id => id > a)) {
      const excluded = blocked.includes(b);
      assert.equal(excluded,exclusions[n][b].includes(a));
      if (family(a) === family(b)) {
        assert(excluded);
        within++;
      } else if (excluded) extra.push([a,b]);
    }
  }
  const group = records.filter(p=>+p.n===n);
  const exceptions = group.filter(p=>!compatible(n,p.ind)).map(hash);
  console.log({n,within,extra,records:group.length,hashes:unique(group.map(hash)),
    boards:unique(group.map(board)),exceptions});
}

// Is there a choice of one rule per card with a unique, irredundant solution?
// Maintain the survivors with each individual rule left out. Once a rule
// becomes redundant, adding more conditions cannot make it necessary again.
const full = (1n << BigInt(ALL_CODES.length)) - 1n;
const masks = new Map(ids.map(id=>[id,getCard(id).candidates.map(({lawId})=>{
  const test = getLawFn(lawId);
  return ALL_CODES.reduce((bits,c,i)=>test(c) ? bits | (1n << BigInt(i)) : bits,0n);
})]));
function feasible(cards, i=0, bits=full, omitted=[]) {
  if (i === cards.length) return (bits & (bits-1n)) === 0n;
  for (const rule of masks.get(cards[i])) {
    const next = bits & rule;
    if (!next || next === bits) continue;
    const cut = omitted.map(x=>x & rule);
    if (cut.includes(next)) continue;
    if (feasible(cards, i+1, next, [...cut,bits])) return true;
  }
  return false;
}
function model(cards) {
  if (unique(cards.map(family)) !== cards.length) return false;
  return Math.max(...cards) <= 22 ||
    (cards.filter(id=>id<=22).length <= 2 && cards.some(id=>id>=26));
}
const results = [];
for (const {n,cards,c,hash:control,last} of examples) {
  assert(c.every(id=>ids.includes(id) && !cards.includes(id) && compatible(n,[...cards,id])));
  if (control) {
    const original = records.find(p=>hash(p)===control);
    assert.deepEqual(original.ind,[...cards,last]);
    assert(c.includes(last));
  }
  if (cards.length !== n-1) continue;
  const math = ids.filter(id=>!cards.includes(id) && feasible([...cards,id]));
  const local = math.filter(id=>model([...cards,id]));
  const filtered = local.filter(id=>compatible(n,[...cards,id]));
  results.push({n,selected:cards.join(","),control,math:math.length,local:local.length,
    filtered:filtered.length,official:c.length,onlyLocal:filtered.filter(id=>!c.includes(id)).join(","),
    onlyOfficial:c.filter(id=>!filtered.includes(id)).join(",")});
}
console.table(results);
const sample = [6,13,26];
const subsets = examples.filter(e=>e.n===4 && e.cards.length===2 && e.cards.every(id=>sample.includes(id)));
assert.equal(subsets.length,3);
console.log("Intersection of three two-card lists",ids.filter(id=>subsets.every(s=>s.c.includes(id))));
