// Run with Node.js 24. Reads the local sample only. No network access.
import { readFileSync, writeFileSync } from "node:fs";
import { ALL_CODES } from "../src/core/constants.ts";
import { getCard } from "../src/core/criteriaCards.ts";
import { getLawFn } from "../src/core/lawMap.ts";

const here = name => new URL(name, import.meta.url);
const readLines = name => readFileSync(here(name), "utf8").trim().split(/\r?\n/).map(JSON.parse);
const historical = [...readLines("samples.jsonl"), ...readLines("validation.jsonl")];
const records = [...historical, ...readLines("followup.jsonl")];
const prior = new Map(readLines("previous-69.jsonl").map(r => [r.hash, r]));
const key = s => s.replace(/\s/g, "").toUpperCase();
// Compare truth tables because several law IDs are aliases for the same test.
const masks = new Map();
function mask(id) {
  if (!masks.has(id)) {
    const test = getLawFn(id);
    masks.set(id, ALL_CODES.map(code => Number(test(code))).join(""));
  }
  return masks.get(id);
}
const cards = Array.from({length: 48}, (_, i) =>
  getCard(i + 1).candidates.map(({lawId}) => mask(lawId)));

const boardKey = ids => [...ids].sort((a,b) => a-b).join("-");

// Fit only on the two earlier batches. Count each card set once, across modes.
// Ridge least squares with a free intercept and one coefficient per card.
function fitCards(records) {
  const training = new Map();
  for (const {response: p} of records) {
    const board = boardKey(p.ind);
    if (training.has(board) && training.get(board).par !== p.par) {
      throw new Error("Inconsistent training par for " + board);
    }
    training.set(board, p);
  }
  const size = cards.length + 1;
  const matrix = Array.from({length: size}, () => new Float64Array(size + 1));
  for (let i = 1; i < size; i++) matrix[i][i] = 0.01;
  for (const {ind, par} of training.values()) {
    const active = [0, ...ind];
    for (const i of active) {
      for (const j of active) matrix[i][j]++;
      matrix[i][size] += par;
    }
  }
  for (let i = 0; i < size; i++) {
    const pivot = matrix[i][i];
    for (let j = i; j <= size; j++) matrix[i][j] /= pivot;
    for (let k = 0; k < size; k++) {
      if (k === i) continue;
      const factor = matrix[k][i];
      for (let j = i; j <= size; j++) matrix[k][j] -= factor * matrix[i][j];
    }
  }
  return matrix.map(row => row[size]);
}
const weights = fitCards(historical);

// Process the historical sample first, then new classic games and finally other modes.
const priority = r => ({recheck: 0, classic: 1, "mode-pair": 3, extra: +r.response.m ? 4 : 2,
  validation: 5, followup: 6})[r.source];
const seen = new Set(), seenCards = new Set();
const seenPuzzles = new Set(), byHash = new Map(), baseGames = new Map();
const lookup = new Map(), reverse = new Map(), conflicts = new Set();
const rows = [];
const rounds = (par, m) => Math.ceil((m === 0 ? par : Math.ceil(par * 1.5)) / 3);
for (const {source, index, requested, response: p} of records.sort((a,b) => priority(a) - priority(b))) {
  const hash = key(p.hash), n = +p.n, m = +p.m, d = +p.d;
  const matches = requested.h ? key(requested.h) === hash :
    requested.n === n && requested.m === m && requested.d === d;
  if (!matches || p.status !== "ok" || !Number.isInteger(p.par) || !Number.isInteger(p.color) ||
      !/^[A-I][456][0-9A-Z]+$/.test(hash) || !/^[1-5]{3}$/.test(p.code) ||
      parseInt(hash.slice(2), 36) !== +p.idPartie ||
      ![p.crypt, p.ind, p.law, ...(m === 1 ? [p.fake] : [])].every(a =>
        Array.isArray(a) && a.length === n && a.every(Number.isInteger))) {
    throw new Error("Unexpected data for " + hash);
  }

  const ids = p.ind;
  if (ids.some((id, i) => !cards[id-1]?.includes(mask(p.law[i])))) {
    throw new Error("Rule does not match card for " + hash);
  }
  if (source === "recheck") {
    const old = prior.get(hash);
    if (!old || old.ind.join() !== ids.join() || old.par !== p.par || old.d !== d) {
      throw new Error("Historical metadata differs for " + hash);
    }
  }
  const signature = JSON.stringify([m, d, n, p.code, p.color, p.par, ids, p.law, p.crypt, p.fake]);
  if (byHash.has(hash) && byHash.get(hash) !== signature) throw new Error("Same hash changed: " + hash);
  byHash.set(hash, signature);
  for (const [i, number] of p.crypt.entries()) {
    const rule = p.color + "/" + p.law[i];
    if ((lookup.has(rule) && lookup.get(rule) !== number) ||
        (reverse.has(number) && reverse.get(number) !== rule)) conflicts.add(hash);
    lookup.set(rule, number);
    reverse.set(number, rule);
  }
  const board = boardKey(ids);
  const puzzle = ids.map((id,i) => id + "/" + p.law[i]).sort().join("-");
  baseGames.set(hash, {m, d, n, board, puzzle, code: p.code, par: p.par});
  const newPuzzle = !seenPuzzles.has(puzzle);
  seenPuzzles.add(puzzle);
  let split;
  if (seen.has(hash)) split = "duplicate";
  else if (source === "recheck" || (source === "classic" && index <= 135)) split = "develop";
  else if (source === "mode-pair") split = "paired";
  else if (seenCards.has(board)) split = "seen-cards";
  else if (source === "validation") split = "blind";
  else if (source === "followup") split = "new-board";
  else split = m ? "other-mode" : "validate";
  seen.add(hash);
  seenCards.add(board);

  const rules = p.law.map(getLawFn);
  const hits = ALL_CODES.filter(c => rules.every(test => test(c)));
  const unique = hits.length === 1 && Number(hits[0].join("")) === Number(p.code);
  const minLeft = Math.min(...rules.map((_, j) =>
    ALL_CODES.filter(c => rules.every((test, i) => i === j || test(c))).length
  ));

  // Individual rule support >= n is necessary for a non-redundant puzzle.
  const choices = ids.map(id => cards[id-1].filter(bits => bits.split("1").length - 1 >= n).length);
  const bits = choices.reduce((total, k) => total + Math.log2(k), 0);
  const count = (lo, hi) => ids.filter(id => id >= lo && id <= hi).length;
  const previous = Math.max(n, 5, Math.round(bits - (n-1)/4));
  const estimate = Math.max(n, 5, Math.round(1.1 + 0.7*bits + 0.1*n + 0.35*(d === 2)
    + 0.3*ids.includes(19) - 0.85*ids.includes(22)
    - 0.25*count(11,15) - 0.1*count(8,10) + 1e-10));
  const weighted = Math.max(n, 5, Math.round(ids.reduce((s,id) => s + weights[id], weights[0])));

  rows.push({source, index, hash, split, newPuzzle, m, d, n, color: p.color,
    cards: ids.join("|"), crypt: p.crypt.join("|"), choices: choices.join("|"),
    bits: bits.toFixed(4), maxCard: Math.max(...ids), cards18to22: count(18,22),
    cards23to48: count(23,48), cards26to48: count(26,48), unique, minLeft, par: p.par, previous, estimate,
    error: estimate - p.par, sameRounds: rounds(estimate,m) === rounds(p.par,m),
    weighted, weightedError: weighted - p.par, weightedRounds: rounds(weighted,m) === rounds(p.par,m)});
}

function writeTable(name, data) {
  const csv = [Object.keys(data[0]).join(","), ...data.map(r => Object.values(r).join(","))];
  writeFileSync(here(name), csv.join("\n") + "\n");
}
writeTable("metrics.csv", rows);
const distinct = rows.filter(r => r.split !== "duplicate");
const mean = values => (values.reduce((a,b) => a+b, 0) / values.length).toFixed(3);
const summary = [];
for (const m of [0,1,2]) for (const d of [0,1,2]) for (const n of [4,5,6]) {
  const match = r => r.m === m && r.d === d && r.n === n;
  const group = distinct.filter(match);
  const test = group.filter(r => r.split === "blind");
  const par = group.map(r => r.par);
  const high = group.map(r => r.cards23to48);
  const sample = rows.filter(r => match(r) && r.source === "validation");
  const fresh = rows.filter(r => match(r) && r.source === "followup");
  const unseen = fresh.filter(r => r.split === "new-board");
  summary.push({
    m, d, n, draws: rows.filter(match).length, distinct: group.length,
    validationDraws: sample.length, validationDistinct: new Set(sample.map(r=>r.hash)).size,
    parMin: Math.min(...par), parMean: mean(par), parMax: Math.max(...par),
    cards23to48Min: Math.min(...high), cards23to48Max: Math.max(...high),
    blind: test.length,
    previousExact: test.filter(r => r.previous === r.par).length,
    estimateExact: test.filter(r => r.estimate === r.par).length,
    estimateMAE: test.length ? mean(test.map(r => Math.abs(r.error))) : "",
    followupDraws: fresh.length, newBoards: unseen.length,
    weightedExact: unseen.filter(r => !r.weightedError).length,
    weightedMAE: unseen.length ? mean(unseen.map(r => Math.abs(r.weightedError))) : "",
  });
}
writeTable("summary.csv", summary);
// Pool modes only for the base problem. Keep card/law pairs together if shuffled.
function groupBy(items, keyFn) {
  const result = new Map();
  for (const item of items) {
    const k = keyFn(item);
    if (!result.has(k)) result.set(k, []);
    result.get(k).push(item);
  }
  return [...result.values()];
}
const byDifficulty = [];
for (const d of [0,1,2]) for (const n of [4,5,6]) {
  const matches = r => r.d === d && r.n === n;
  const fresh = rows.filter(r => matches(r) && r.source === "followup");
  const test = fresh.filter(r => r.split === "new-board");
  const games = [...baseGames.values()].filter(matches);
  const boards = groupBy(games, r => r.board);
  const puzzles = groupBy(games, r => r.puzzle);
  const paired = puzzles.filter(g => new Set(g.map(r => r.m)).size > 1);
  const mismatch = (g, field) => new Set(g.map(r => r[field])).size > 1;
  byDifficulty.push({
    d, n, draws: rows.filter(matches).length, hashes: games.length, boards: boards.length,
    basePuzzles: puzzles.length, multiMode: paired.length,
    changedCode: paired.filter(g => mismatch(g,"code")).length,
    changedPar: paired.filter(g => mismatch(g,"par")).length,
    boardMeanPar: mean(boards.map(g => g[0].par)),
    followupDraws: fresh.length, unseenBoards: test.length,
    previousExact: test.filter(r => r.previous === r.par).length,
    estimateExact: test.filter(r => !r.error).length,
    weightedExact: test.filter(r => !r.weightedError).length,
  });
}
writeTable("by-difficulty.csv", byDifficulty);
console.log({records: rows.length, distinct: seen.size, boards: seenCards.size, puzzles: seenPuzzles.size,
  cryptNumbers: reverse.size, cryptConflicts: [...conflicts],
  failedRules: rows.filter(r => !r.unique || r.minLeft < 2).map(r=>r.hash)});
for (const split of ["develop", "validate", "other-mode", "blind", "new-board"]) {
  const group = rows.filter(r => r.split === split);
  for (const method of split === "new-board" ? ["previous","estimate","weighted"] : ["previous","estimate"]) {
    const errors = group.map(r => Math.abs(r[method]-r.par));
    console.log(split, method, {size: group.length, exact: errors.filter(e => !e).length,
      mae: errors.reduce((s,e) => s+e,0)/group.length, max: Math.max(...errors),
      rounds: group.filter(r => rounds(r[method],r.m) === rounds(r.par,r.m)).length});
  }
}
