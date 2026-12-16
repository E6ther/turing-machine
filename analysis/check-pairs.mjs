// Offline counts of distinct real-card sets and rule choices, ignoring card order.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { ALL_CODES } from "../src/core/constants.ts";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";

const local = file => new URL(file, import.meta.url);
const blocked = JSON.parse(readFileSync(local("wizard-check.json"), "utf8")).excludedByFirstCard;
const sizes = [4,5,6];
const ids = Array.from({length:48}, (_,i) => i+1);
const ends = [4,7,10,13,15,17,18,19,21,22,23,24,25,27,30,32,33,35,36,38,41,42,44,47,48];
const family = id => ends.findIndex(end => id <= end);
const rules = new Map(ids.map(id => [id, getCard(id).candidates.map(({lawId}) => {
  const test = getLawFn(lawId);
  const mask = ALL_CODES.reduce((m,c,i) => test(c) ? m | (1n << BigInt(i)) : m, 0n);
  return {id,lawId,test,mask};
})]));
const full = (1n << BigInt(ALL_CODES.length)) - 1n;

function verify(example) {
  const remaining = skip => ALL_CODES.filter(c => example.every((r,j) => j===skip || r.test(c)));
  assert.equal(remaining(-1).length,1);
  for (let i=0; i<example.length; i++) assert(remaining(i).length >= 2);
}

function analyze(a,b) {
  const rest = ids.filter(id => id!==a && id!==b);
  const tally = new Map(sizes.map(n => [n,{
    math:0, grouped:0, model:0, otherPairs:0, boards:new Set(), modelBoards:new Set(), sample:null
  }]));
  const selected = [];
  function record() {
    const n = selected.length;
    const t = tally.get(n);
    if (!t) return;
    const cards = selected.map(r=>r.id);
    const key = cards.join("-");
    t.math++;
    t.boards.add(key);
    t.sample ??= [...selected];
    if (new Set(cards.map(family)).size !== n) return;
    t.grouped++;
    // Simple and standard use 1..22. For a hard set, test only the observed pool constraints.
    if (cards.some(id=>id>22) && (cards.filter(id=>id<=22).length>2 || !cards.some(id=>id>=26))) return;
    t.model++;
    t.modelBoards.add(key);
    if (t.model === 1) t.sample = [...selected];
    // A separate diagnostic: never look up the pair under test in this filter.
    if (cards.some((x,i) => cards.some((y,j) => j>i && j>=2 && blocked[n][x].includes(y)))) return;
    if (++t.otherPairs === 1) t.sample = [...selected];
  }
  // omitted[i] is the intersection of all selected rules except i. Once it
  // equals the full intersection, later rules cannot make i necessary again.
  function visit(start, hits, omitted) {
    if ((hits & (hits-1n))===0n) { record(); return; }
    if (selected.length===6) return;
    const fixed = selected.length<2;
    const choices = fixed ? [selected.length===0 ? a : b] : rest;
    for (let i=start; i<choices.length; i++) {
      for (const rule of rules.get(choices[i])) {
        const next = hits & rule.mask;
        if (!next || next===hits) continue;
        const cut = omitted.map(bits=>bits & rule.mask);
        if (cut.includes(next)) continue;
        selected.push(rule);
        visit(fixed ? 0 : i+1,next,[...cut,hits]);
        selected.pop();
      }
    }
  }
  visit(0,full,[]);
  return sizes.map(n=>{
    const t = tally.get(n);
    if (t.sample) verify(t.sample);
    assert.equal(blocked[n][a].includes(b),blocked[n][b].includes(a));
    return {a,b,n,wizardAllowed:!blocked[n][a].includes(b),
      math:t.math,mathBoards:t.boards.size,grouped:t.grouped,model:t.model,
      modelBoards:t.modelBoards.size,otherPairs:t.otherPairs,
      example:t.sample?.map(r=>r.id+"/"+r.lawId).join("|") ?? ""};
  });
}

const rows = [];
for (const a of ids) for (const b of ids) {
  if (b<=a || family(a)===family(b) || !sizes.some(n=>blocked[n][a].includes(b))) continue;
  const counts = analyze(a,b);
  rows.push(...counts);
  console.log(a,b,counts.map(r=>[r.wizardAllowed,r.math,r.grouped,r.model,r.otherPairs]));
}
assert.equal(rows.length,39);
writeFileSync(local("pair-counts.csv"), [Object.keys(rows[0]).join(","),
  ...rows.map(r=>Object.values(r).join(","))].join("\n")+"\n");
