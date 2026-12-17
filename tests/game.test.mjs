import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

// Use the project's TypeScript loader and an isolated, synchronous browser store.
const vite = await createServer({
  cacheDir: "node_modules/.vite-tests",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const storage = new Map();
globalThis.window = {
  location: { origin: "https://example.org" },
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  },
};
const { getLawFn } = await vite.ssrLoadModule("/src/core/lawMap.ts");
const { getCard } = await vite.ssrLoadModule("/src/core/criteriaCards.ts");
const { ALL_CODES } = await vite.ssrLoadModule("/src/core/constants.ts");
const { challengeDay, challengeDate, dailyHash, parseDailyHash, nextChallengeAt, completeDaily, dailyProgress } =
  await vite.ssrLoadModule("/src/core/daily.ts");
const { summarizeResult, shareResult } = await vite.ssrLoadModule("/src/core/result.ts");
const { localHash, gamePath, puzzleLink, isPuzzleHash } = await vite.ssrLoadModule("/src/core/puzzleLink.ts");
const { PuzzleNumber } = await vite.ssrLoadModule("/src/components/PuzzleNumber.tsx");
const { localProblem, newLocalProblem } = await vite.ssrLoadModule("/src/core/localPuzzle.ts");
const { localPar } = await vite.ssrLoadModule("/src/core/localRules.ts");
const { nextMarkers } = await vite.ssrLoadModule("/src/core/markers.ts");
const { useGameStore: store, unfinishedGames, prepareGame } = await vite.ssrLoadModule("/src/store/gameStore.ts");
const openGame = hash => prepareGame(hash).open();
const { ResultPanel } = await vite.ssrLoadModule("/src/components/ResultPanel.tsx");
const { GameConsole } = await vite.ssrLoadModule("/src/components/GameControls.tsx");
const { TestHistory } = await vite.ssrLoadModule("/src/components/TestHistory.tsx");
const { VerifierPanel } = await vite.ssrLoadModule("/src/components/VerifierPanel.tsx");
const { MarkerBoard } = await vite.ssrLoadModule("/src/components/MarkersBox.tsx");
const { Setup } = await vite.ssrLoadModule("/src/pages/Setup.tsx");
const problem = localProblem("L1E600000000");

function snapshot(p) {
  return { ...p, verifiers: p.verifiers.map(v => v.lawId) };
}

function checkSolution(p) {
  const matches = skip => ALL_CODES.filter(code =>
    p.verifiers.every((v,i) => i === skip || v.fn(code)));
  assert.deepEqual(matches(-1), [p.secretCode], p.hash);
  for (const [i,id] of p.ind.entries()) {
    assert(getCard(id).candidates.some(c => c.lawId === p.verifiers[i].lawId));
    assert(matches(i).length >= 2, p.hash + " redundant " + id);
  }
}

test("设置页沿用上次开局配置，记录损坏或无法读取时使用默认值", t => {
  const key = "turing-machine-last-settings";
  const checked = () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Setup)));
    return [...html.matchAll(/<input[^>]+type="radio"[^>]*>/g)]
      .flatMap(([input], i) => input.includes("checked") ? [i] : []);
  };
  const defaults = [0, 4, 6]; // 经典、标准、4 个验证器
  assert.deepEqual(checked(), defaults);
  storage.set(key, JSON.stringify({m:2,d:0,n:6}));
  assert.deepEqual(checked(), [2, 3, 8]);
  for (const invalid of ["{", "null", '{"m":1,"d":2,"n":7}', '{"m":"1","d":0,"n":5}']) {
    storage.set(key, invalid);
    assert.deepEqual(checked(), defaults);
  }
  storage.delete(key);
  t.mock.method(window.localStorage, "getItem", () => { throw new Error("storage unavailable"); });
  assert.deepEqual(checked(), defaults);
});

test("试玩标记板只开放指定格子，正式游戏可以操作所有数字", () => {
  const board = props => renderToStaticMarkup(createElement(MarkerBoard, { markers: {}, ...props }));
  assert.doesNotMatch(board({ allowedKeys: ["2-1"] }), /清空标记/);
  assert.match(board({ onClear: () => {} }), /清空标记/);
  function enabled(allowedKeys, markers = {}) {
    const html = renderToStaticMarkup(createElement(MarkerBoard, { markers, allowedKeys }));
    return [...html.matchAll(/<button([^>]*data-mark[^>]*)>/g)]
      .filter(([,attrs]) => !attrs.includes("disabled"))
      .map(([,attrs]) => attrs.match(/aria-label="([^，]+)/)[1]);
  }
  assert.equal(enabled(undefined).length, 15);
  assert.deepEqual(enabled([]), []);
  assert.deepEqual(enabled(["2-1","2-3","2-5"]), ["紫圆形 1","紫圆形 3","紫圆形 5"]);
  assert.deepEqual(enabled(["1-3"], {"1-3":2}), ["黄方块 3"]);
  assert.deepEqual(enabled([], {"1-3":1}), []);
});

test("数字标记可排除奇数、确认数字和恢复，不改动原标记和正式存档", () => {
  const before = store.getState().markers;
  let marks = {};
  for (const digit of [1,3,5]) marks = nextMarkers(marks, 2, digit);
  assert.deepEqual(marks, {"2-1":2, "2-3":2, "2-5":2});
  const excluded = nextMarkers(marks, 1, 3);
  const confirmed = nextMarkers(excluded, 1, 3);
  assert.equal(excluded["1-3"], 2);
  assert.equal(confirmed["1-3"], 1);
  assert.deepEqual(nextMarkers(confirmed, 1, 3), marks);
  assert.equal(store.getState().markers, before);
});

test("规则页例题的四张卡、两轮反馈和唯一解与教学步骤一致", () => {
  const puzzle = localProblem("L1A40000003J");
  assert.deepEqual(puzzle.ind, [7,12,9,2]);
  assert.deepEqual(puzzle.verifiers.map(v => v.lawId), [36,90,47,25]);
  assert.deepEqual(puzzle.verifiers.map((v,i) => v.fn(i < 3 ? [5,3,5] : [2,5,4])), [false,true,true,true]);
  assert.deepEqual(puzzle.secretCode, [2,3,2]);
  checkSolution(puzzle);
});

test("噩梦模式的卡面只显示编号，经典和极限仍可按字母选中卡组", () => {
  const render = (hiddenMapping, displayOrder) => renderToStaticMarkup(createElement(VerifierPanel, {
    displayOrder, hiddenMapping, results: [false, undefined], selected: 1, canSelect: true,
  }));
  const hidden = render(true, [[18], [41]]);
  assert.match(hidden, /18 号卡/);
  assert.match(hidden, /41 号卡/);
  assert.doesNotMatch(hidden, /放大 [AB]|data-selected="true"|data-result=|aria-pressed|已选中|通过/);
  for (const cards of [[[41], [18]], [[1, 41], [2, 18]]]) {
    const visible = render(false, cards);
    assert.match(visible, /放大 A 的第 41 号卡/);
    assert.match(visible, /未通过/);
    assert.match(visible, /已选中/);
  }
});

test("历史记录至少保留八行，只突出已提问的当前轮", () => {
  function history(count, currentRound) {
    const records = Array.from({ length: count }, (_, i) => ({
      round: i + 1, proposal: [1, 2, 3], cardIndex: 0, result: true,
    }));
    const html = renderToStaticMarkup(createElement(TestHistory, { records, totalCards: 4, currentRound }));
    return html.split("<tbody>")[1].split("</tbody>")[0];
  }
  assert.equal(history(0, 1).match(/aria-hidden="true"/g).length, 8);
  assert.doesNotMatch(history(1, 2), /aria-current/);
  for (const n of [1, 8, 12]) {
    const html = history(n, n);
    assert.equal(html.match(/<tr/g).length, Math.max(8, n));
    assert.equal(html.match(/aria-current="step"/g).length, 1);
    assert.match(html, new RegExp(`aria-current="step"[^>]*><th scope="row">${n}</th>`));
  }
});

test("只有引导试玩限制选数、提问和提交，正式游戏不受影响", () => {
  const target = [5,3,5];
  const guide = { target, verifier: 0 };
  function enabled(props) {
    const html = renderToStaticMarkup(createElement(GameConsole, {
      proposal: target, confirmed: null, selected: null, questionCount: 0,
      results: Array(4).fill(undefined), ...props,
    }));
    return [...html.matchAll(/<button([^>]*)>([^<]+)<\/button>/g)]
      .filter(([,attrs]) => !attrs.includes("disabled")).map(([, ,label]) => label);
  }
  assert.deepEqual(enabled({guide,proposal:[5,3,0]}), ["5","3","5"]);
  assert.deepEqual(enabled({guide}), ["5","3","5","锁定密码"]);
  assert.deepEqual(enabled({guide,confirmed:target}), ["A","修改密码"]);
  assert.deepEqual(enabled({guide:{target,verifier:"marks"},confirmed:target,questionCount:1}), []);
  assert.deepEqual(enabled({guide:{target,verifier:1},confirmed:target,questionCount:1}), ["B"]);
  assert.deepEqual(enabled({guide:{target,verifier:"history"},confirmed:target,questionCount:2}), []);
  assert.deepEqual(enabled({guide:{target,verifier:2},confirmed:target,questionCount:2}), ["C"]);
  assert.deepEqual(enabled({guide:{target,verifier:"marks"},confirmed:target,questionCount:3}), []);
  assert.deepEqual(enabled({guide:{target,verifier:3},confirmed:target,questionCount:3}), ["下一轮"]);
  assert.deepEqual(enabled({guide:{target:[2,5,4],verifier:"history"},confirmed:[2,5,4],questionCount:1}), []);
  assert.deepEqual(enabled({guide:{target:[2,5,4],verifier:null},confirmed:[2,5,4],questionCount:1}), ["提交答案"]);
  assert.equal(enabled({}).length, 17);
  assert.deepEqual(enabled({confirmed:target}), ["A","B","C","D","修改密码","提交答案"]);
});

test("本地 27 种配置均为唯一解且无冗余，切换模式保留真实题目", () => {
  const ends = [4,7,10,13,15,17,18,19,21,22,23,24,25,27,30,32,33,35,36,38,41,42,44,47,48];
  for (const d of [0,1,2]) for (const n of [4,5,6]) for (let seed=0;seed<40;seed++) {
    const play = m => localProblem(localHash({m,d,n},seed));
    const p = play(0);
    const ids = p.ind;
    assert.equal(ids.length,n);
    assert.equal(new Set(ids).size,n);
    assert.equal(p.difficulty,d);
    assert.equal(p.mode,0);
    const families = new Set(ids.map(id => ends.findIndex(end => id <= end)));
    if (d === 0 && n === 6) {
      assert(families.size >= 5);
      assert(!(ids.includes(1) && ids.includes(2)));
      assert(!(ids.includes(3) && ids.includes(4)));
    } else assert.equal(families.size,n);
    if (d === 0) assert(Math.max(...ids) <= 17);
    if (d === 1) assert(Math.max(...ids) >= 18 && Math.max(...ids) <= 22);
    if (d === 2) assert(Math.max(...ids) >= 26 && ids.filter(id => id <= 22).length <= 2);
    assert.equal(p.par,localPar(ids));
    checkSolution(p);
    for (const m of [1,2]) {
      const q = play(m);
      assert.deepEqual(snapshot(q),{...snapshot(p),mode:m,hash:localHash({m,d,n},seed),fake:q.fake});
      if (m === 1) {
        assert.equal(q.fake.length,n);
        assert(q.fake.every(id => id >= 1 && id <= 25));
        assert.equal(new Set([...ids,...q.fake]).size,n*2);
      } else assert.equal(q.fake,undefined);
    }
  }
});

test("简单六卡可生成 884 道题，438 种卡组，所有解均通过反向校验", () => {
  const puzzles = new Map();
  for (let i=0;i<11000;i++) {
    const p = localProblem(localHash({m:0,d:0,n:6},i));
    const key = p.ind.map((id,j) => id + "/" + p.verifiers[j].lawId).sort().join();
    puzzles.set(key,p);
  }
  assert.equal(puzzles.size,884);
  assert.equal(new Set([...puzzles.values()].map(p => [...p.ind].sort().join())).size,438);
  for (const p of puzzles.values()) checkSolution(p);
});

test("平方根 PAR 只计算真实卡，互补项保留，整组向上取整", () => {
  for (const [ids,par] of [
    [[2,10,17,19,21,22],7], [[4,24,30,40,46],9], [[2,27,42,46],8],
    [[4,27,42,46],7], [[4,32,35,36,42],8], [[2,14,25,41,46],10],
  ]) assert.equal(localPar(ids),par);
});

test("简单六卡随机开局避开颜色互换的近期卡组，指定题号不重抽", t => {
  const recent = "turing-machine-recent-easy-six";
  storage.delete(recent);
  // 种子 0 和 174 对应颜色互换的卡组，种子 1 使用另一组卡片。
  const seeds = [0,174,1];
  t.mock.method(Math,"random",() => (seeds.shift() + 0.5) / 36 ** 8);
  const settings = {m:0,d:0,n:6};
  const first = newLocalProblem(settings);
  assert.equal(first.hash,"L1A600000000");
  assert.deepEqual(first.ind,[10,9,15,16,6,2]);
  assert.equal(newLocalProblem(settings).hash,"L1A600000001");
  const history = storage.get(recent);
  assert.deepEqual(localProblem(localHash(settings,174)).ind,[7,10,9,3,16,15]);
  assert.equal(storage.get(recent),history);
  storage.delete(recent);
});

test("答对后解析默认收起，主动查看答案时展开，答错后继续推理不泄露规则", () => {
  const render = (view, puzzle, records = []) => renderToStaticMarkup(createElement(ResultPanel, {
    view, problem: puzzle, records, attempt: [1, 1, 1],
  }));
  const retry = render("incorrect", problem);
  assert.match(retry, /回答有误/);
  assert.match(render("correct", problem), /仅凭卡片上的线索/);
  assert.doesNotMatch(retry, /答案解析|正确密码|images\/laws/);
  assert.equal(retry.match(/class="confirmed-code"/g)?.length, 1);
  for (const mode of [0, 1, 2]) {
    const puzzle = localProblem(localHash({m: mode, d: 1, n: 6}, 17));
    const longGame = Array.from({length: 20}, (_, i) => ({round: i + 1, cardIndex: 0, result: true}));
    for (const records of [[], longGame]) {
      const correct = render("correct", puzzle, records);
      assert.match(correct, /<details class="answer-details">/);
      assert.match(correct, /分享战绩/);
      assert.deepEqual([...correct.matchAll(/<small>(\d+) 号卡/g)].map(m => +m[1]), puzzle.ind);
    }
    const html = render("answer-revealed", { ...problem, mode });
    assert.equal(html.match(/class="confirmed-code"/g)?.length, 2);
    assert.match(html, /<details[^>]* open/);
    assert.deepEqual([...html.matchAll(/<img [^>]*laws\/(\d+)_Mini_CNS/g)].map(m => +m[1]), [82, 29, 56, 40, 132, 89]);
    assert.deepEqual([...html.matchAll(/<small>(\d+) 号卡/g)].map(m => +m[1]), problem.ind);
  }
  const local = render("answer-revealed", {
    ...problem, ind: [8, 9, 10, 24], verifiers: [201, 202, 203, 204].map(lawId => ({ lawId })),
  });
  assert.doesNotMatch(local, /images\/laws/);
  for (const rule of ["三个数字1", "三个数字3", "三个数字4", "3个数字为升序"]) {
    assert.ok(local.includes(rule));
  }
});

test("24、25 号卡在全部 125 个密码中各有且仅有一个匹配项", () => {
  assert.equal(ALL_CODES.length, 125);
  for (const id of [24, 25]) {
    const rules = getCard(id).candidates.map(c => getLawFn(c.lawId));
    for (const code of ALL_CODES) {
      assert.equal(rules.filter(fn => fn(code)).length, 1, `卡 ${id}，密码 ${code}`);
    }
  }
});

test("连续两位与三位互斥，折返仍算两位，非连续递增不算", () => {
  for (const [code, expected24, expected25] of [
    [[1, 2, 3], 204, 124], [[5, 4, 3], 83, 124], [[3, 1, 2], 84, 123],
    [[1, 2, 1], 84, 123], [[2, 5, 4], 83, 123], [[1, 3, 5], 83, 122],
  ]) {
    assert.ok(getLawFn(expected24)(code));
    assert.ok(getLawFn(expected25)(code));
  }
});

test("结算按模式调整标准，先比轮数，再比提问次数，平局算赢", () => {
  for (const [counts, won] of [[[3, 2, 2], true], [[3, 2, 1, 1, 1], false], [[3, 3, 3], true]]) {
    const records = counts.flatMap((count, i) =>
      Array.from({ length: count }, (_, cardIndex) => ({ round: i + 1, cardIndex, result: true }))
    );
    const result = summarizeResult({ ...problem, par: 6 }, records);
    assert.deepEqual(result.machine, { rounds: 3, questions: 9 });
    assert.equal(result.won, won);
  }
  for (const [mode, questions] of [[0, 5], [1, 8], [2, 8]]) {
    assert.equal(summarizeResult({ ...problem, mode, par: 5 }, []).machine.questions, questions);
  }
});

test("惩罚只增加结算轮数，胜负和分享一致，记录中不插入空轮", () => {
  const puzzle = { ...problem, mode: 0, par: 9 };
  const records = Array.from({ length: 6 }, (_, i) => ({
    round: Math.floor(i / 3) + 1, cardIndex: i % 3, result: true,
  }));
  for (const penaltyRounds of [0, 1, 2]) {
    const result = summarizeResult(puzzle, records, penaltyRounds);
    assert.deepEqual(result.player, { rounds: 2 + penaltyRounds, questions: 6 });
    assert.equal(result.won, penaltyRounds < 2);
    assert.equal(result.rounds.length, 2);
    const text = shareResult(puzzle, result);
    assert.ok(text.includes(`我：${2 + penaltyRounds} 轮 6 问`));
    assert.equal(text.split("\n").filter(line => line.startsWith("🟩")).length, 2);
    const html = renderToStaticMarkup(createElement(ResultPanel, {
      view: "correct", problem: puzzle, records, penaltyRounds, attempt: puzzle.secretCode,
    }));
    for (const body of [html, text]) {
      if (penaltyRounds) assert.ok(body.includes(`含惩罚 ${penaltyRounds} 轮`));
      else assert.doesNotMatch(body, /惩罚/);
    }
  }
  const zero = summarizeResult(puzzle, [], 4);
  assert.deepEqual(zero.player, { rounds: 4, questions: 0 });
  assert.equal(zero.won, false);
  assert.equal(zero.rounds.length, 0);
  const sevenQuestions = [...records, { round: 3, cardIndex: 0, result: true }];
  assert.equal(summarizeResult(puzzle, sevenQuestions).won, true);
  assert.equal(summarizeResult(puzzle, sevenQuestions, 1).won, false);
});

test("历史、结算和分享按时间顺序显示整行橙色，每轮惩罚只计一次", () => {
  const records = [
    {round: 2, proposal: [1,2,3], cardIndex: 0, result: true},
    {round: 2, proposal: [1,2,3], cardIndex: 1, result: false},
    {round: 5, proposal: [3,4,5], cardIndex: 2, result: true},
  ];
  const penaltyRoundNumbers = [1, 3, 4, 6];
  const result = summarizeResult(problem, records, 4, penaltyRoundNumbers);
  assert.deepEqual(result.player, { rounds: 6, questions: 3 });
  const penalty = "🟧".repeat(6);
  const lines = shareResult(problem, result).split("\n").filter(s => /^[🟧🟩🟥⬜]/u.test(s));
  assert.deepEqual(lines, [penalty, "🟩🟥⬜⬜⬜⬜", penalty, penalty, "⬜⬜🟩⬜⬜⬜", penalty]);
  const html = renderToStaticMarkup(createElement(ResultPanel, {
    view: "correct", problem, records, penaltyRounds: 4, penaltyRoundNumbers, attempt: problem.secretCode,
  }));
  const history = renderToStaticMarkup(createElement(TestHistory, {
    records, totalCards: 6, currentRound: 7, penaltyRoundNumbers,
  }));
  for (const body of [html, history]) {
    assert.equal(body.match(/data-result="penalty"/g).length, 24);
    assert.deepEqual([...body.matchAll(/<th scope="row">(\d+)<\/th>/g)].map(m => +m[1]), [1,2,3,4,5,6]);
  }
  const noQuestions = summarizeResult(problem, [], 2, [1, 2]);
  assert.deepEqual(noQuestions.player, {rounds: 2, questions: 0});
  assert.ok(shareResult(problem, noQuestions).includes([penalty, penalty].join("\n")));
});

const state = store.getState;
const key = "turing-machine-game";
async function restore(raw) {
  state().clearState();
  storage.set(key, raw);
  await store.persist.rehydrate();
}

test("游戏标题分三段显示，题号文本不含空格且可直接搜索", () => {
  for (const hash of ["D1B620240229", "L1B6000C29NL", "L1I6ZZZZZZZZ"]) {
    const html = renderToStaticMarkup(createElement(PuzzleNumber, { hash }));
    const title = html.replace(/<[^>]+>/g, "");
    assert.equal(title, "#" + hash);
    assert.deepEqual([...html.matchAll(/>([^<]+)</g)].map(m => m[1]),
      ["#" + hash.slice(0, 2), hash.slice(2, 4), hash.slice(4)]);
    assert.equal(localProblem(title).hash, hash);
    assert.equal(gamePath(title), "/game?h=" + hash);
  }
});

test("每日挑战按北京时间 04:00 切换，跨年和闰日不受浏览器时区影响", () => {
  for (const [boundary, previous, current] of [
    ["2026-12-17T04:00:00+08:00", "2026-12-16", "2026-12-17"],
    ["2026-12-31T20:00:00Z", "2026-12-31", "2027-01-01"],
    ["2024-02-29T15:00:00-05:00", "2024-02-29", "2024-03-01"],
  ]) {
    const time = Date.parse(boundary);
    const before = challengeDay(time - 1);
    assert.equal(challengeDate(before), previous);
    assert.equal(nextChallengeAt(before), time);
    assert.equal(challengeDate(challengeDay(time)), current);
    assert.equal(challengeDay(time), challengeDay(time + 86_399_999));
  }
  assert.equal(dailyHash(parseDailyHash("D1B620240229")), "D1B620240229");
  for (const bad of [
    "D120261217", "D1B620261300", "D2B620261217",
    "D1B620260229", "D1B620260431", "D1B62026121", "D1B720261217", "D1J620261217",
  ]) {
    assert.equal(isPuzzleHash(bad), false);
  }
  assert(!isPuzzleHash("D4ABC123"));
});

test("每日挑战全周使用经典标准六卡，跨日后存档、分享和搜索固定到原题", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw Error("offline"); });
  const time = Date.parse("2026-12-17T03:59:59.999+08:00");
  const clock = t.mock.method(Date, "now", () => time);
  const day = challengeDay();
  for (let i = 0; i < 7; i++) {
    const id = dailyHash(day - i);
    const p = localProblem(id);
    assert.equal(parseDailyHash(id), day - i);
    assert.deepEqual([p.mode, p.difficulty, p.ind.length], [0, 1, 6]);
    assert.deepEqual(snapshot(p), {
      ...snapshot(localProblem(localHash({m:0,d:1,n:6},20261216-i))), hash:id,
    });
    checkSolution(p);
  }
  assert.throws(() => localProblem(dailyHash(day + 1)), /尚未开放/);
  const p = localProblem("#d1 b6 20261216");
  state().setProblem(p);
  state().confirmCode();
  state().selectVerifier(1);
  state().testVerifier();
  clock.mock.mockImplementation(() => time + 1);
  assert.equal(dailyHash(challengeDay()), "D1B620261217");
  await restore(storage.get(key));
  assert.deepEqual(snapshot(state().problem), snapshot(p));
  assert.equal(state().records.length, 1);
  window.location = {origin:"https://example.org"};
  const text = shareResult(p, summarizeResult(p, state().records));
  assert.match(text, /每日挑战 · 2026-12-16/);
  assert(text.endsWith("https://example.org/?h=D1B620261216"));
  const link = new URL(text.split("\n").at(-1));
  assert.deepEqual(snapshot(localProblem(link.searchParams.get("h"))), snapshot(p));
  assert.equal(localProblem(dailyHash(challengeDay())).hash,"D1B620261217");
  assert.equal(fetch.mock.callCount(), 0);
});

test("每日题与普通题共用配置编码，完整日期作为十进制种子", t => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-17T04:00:00+08:00"));
  assert.equal(localHash({m:0,d:1,n:6},20261217), "L1B6000C29NL");
  for (const config of ["B6", "A4", "F5", "I6"]) {
    const hash = "D1" + config + "20261217";
    const p = localProblem(hash);
    assert.deepEqual(snapshot(p), { ...snapshot(localProblem("L1" + config + "000C29NL")), hash });
    checkSolution(p);
  }
  const p = localProblem("D1B620261217");
  const html = renderToStaticMarkup(createElement(ResultPanel, {
    view: "correct", problem: p, records: [], attempt: p.secretCode,
  }));
  assert.match(html, /每日挑战 · 2026-12-17/);
  assert.match(html, /经典 · 标准 · 6 个验证器/);
  assert.match(html, /复制题号 #D1B620261217/);
});

test("普通题号使用全部八位 base36 种子，高于 32 位的部分也影响出题", t => {
  const settings = {m:0,d:1,n:6};
  const max = 36 ** 8 - 1;
  t.mock.method(Math, "random", () => (max + 0.5) / 36 ** 8);
  const p = newLocalProblem(settings);
  assert.equal(p.hash, "L1B6ZZZZZZZZ");
  assert.deepEqual(snapshot(localProblem(p.hash)), snapshot(p));
  assert.notDeepEqual(p.ind, localProblem(localHash(settings, max - 2 ** 32)).ind);
  assert.throws(() => localHash(settings, max + 1));
});

test("同日不同题号分别记录完成状态，连续天数按日期去重", () => {
  const solvedKey = "turing-machine-daily-solved";
  const day = parseDailyHash("D1B620240229");
  storage.set(solvedKey, JSON.stringify(["D1B620240228",null,"bad"]));
  assert.deepEqual(dailyProgress(day), {solved:false,streak:1});
  completeDaily("D1F520240229");
  assert.deepEqual(dailyProgress(day), {solved:false,streak:2});
  completeDaily(dailyHash(day));
  assert.deepEqual(dailyProgress(day), {solved:true,streak:2});
  assert.deepEqual(JSON.parse(storage.get(solvedKey)), ["D1B620240228","D1F520240229","D1B620240229"]);
});

test("每日完成状态按题号去重，隔天保留连续记录，错过一天后重新计算", () => {
  storage.clear();
  const day = challengeDay();
  assert.deepEqual(dailyProgress(day), {solved:false,streak:0});
  completeDaily(dailyHash(day - 1));
  assert.deepEqual(dailyProgress(day), {solved:false,streak:1});
  completeDaily(dailyHash(day));
  completeDaily(dailyHash(day));
  assert.deepEqual(dailyProgress(day), {solved:true,streak:2});
  assert.deepEqual(dailyProgress(day + 2), {solved:false,streak:0});
  completeDaily(dailyHash(day + 2));
  assert.deepEqual(dailyProgress(day + 2), {solved:true,streak:1});
  storage.clear();
});

test("L1 题号、链接、战绩和存档跨设备还原，不访问取题接口", async t => {
  const fetch = t.mock.method(globalThis,"fetch",() => {throw Error("offline");});
  window.location = {origin:"https://example.org"};
  const p = localProblem(" #l1 f6 00abc123 ");
  assert.deepEqual(snapshot(p),{
    hash:"L1F600ABC123",mode:1,difficulty:2,ind:[42,21,26,6,36,33],
    verifiers:[115,81,25,38,57,37],secretCode:[1,3,5],par:9,fake:[11,2,24,22,19,15],
  });
  const link = puzzleLink(p.hash);
  assert.equal(link,"https://example.org/?h=L1F600ABC123");
  assert.equal(gamePath(p.hash),"/game?h=L1F600ABC123");
  assert(shareResult(p,summarizeResult(p,[])).includes("#L1F600ABC123"));
  assert(shareResult(p,summarizeResult(p,[])).endsWith(link));
  state().setProblem(p);
  state().confirmCode();
  state().selectVerifier(0);
  state().testVerifier();
  await restore(storage.get(key));
  assert.deepEqual(snapshot(state().problem),snapshot(p));
  assert.equal(state().records.length,1);
  const fresh = newLocalProblem({m:2,d:0,n:6});
  assert.deepEqual(snapshot(localProblem(fresh.hash)),snapshot(fresh));
  storage.clear();
  assert.deepEqual(snapshot(localProblem(new URL(link).searchParams.get("h"))),snapshot(p));
  for (const bad of ["L2F600ABC123","L1A300000000","L1A4000","L1F600ABC12!","L1A40000000","L1A4000000000","L1F6ABC123"]) {
    assert(!isPuzzleHash(bad));
    assert.throws(() => localProblem(bad));
  }
  assert.equal(fetch.mock.callCount(),0);
});

test("旧题号和无效输入不会请求网络或占用进度", t => {
  state().clearState();
  const fetch = t.mock.method(globalThis, "fetch", () => { throw Error("offline"); });
  openGame("L1B400000001");
  state().cycleMarker(0,3);
  const before = storage.get(key);
  for (const hash of ["#B4B QDB", "E632K5C", "D4ABC123", "A4FAIL", "##L1B400000002", "invalid"]) {
    assert(!isPuzzleHash(hash));
    assert.throws(() => openGame(hash), /题号格式不正确/);
  }
  assert.equal(storage.get(key), before);
  assert.equal(fetch.mock.callCount(), 0);
  state().clearState();
});

test("恢复提案、提问、标记与极限模式的卡组，每轮最多问三次", async () => {
  state().setProblem(problem);
  state().setProposal([3, 2, 4]);
  state().cycleMarker(2, 5);
  state().confirmCode();
  state().selectVerifier(0);
  assert.equal(state().testVerifier(), false);
  state().selectVerifier(1);
  await restore(storage.get(key));
  assert.equal(state().selectedVerifierIndex, 1);
  assert.deepEqual(state().confirmedCode, [3, 2, 4]);
  assert.deepEqual(state().displayOrder[0], [21, 25]);
  assert.equal(state().markers["2-5"], 2);
  assert.equal(state().testVerifier(), true);
  state().selectVerifier(0);
  assert.equal(state().testVerifier(), null);
  state().selectVerifier(2);
  assert.equal(state().testVerifier(), true);
  state().selectVerifier(3);
  assert.equal(state().testVerifier(), null);
  assert.equal(state().records.length, 3);
});

const savedIds = () => unfinishedGames(state()).map(game => game.hash.replaceAll(" ", ""));

test("本地和每日挑战按最近游玩顺序保留，离线续局恢复完整进度", async t => {
  state().clearState();
  const fetch = t.mock.method(globalThis, "fetch", () => { throw Error("offline"); });
  const daily = dailyHash(challengeDay() - 1);
  state().setProblem(problem);
  state().setProposal([3,2,4]);
  state().cycleMarker(1,4);
  state().confirmCode();
  state().selectVerifier(0);
  state().testVerifier();
  state().selectVerifier(2);
  const original = snapshot(state().problem);
  openGame("L1I600000001");
  state().nextRound();
  state().setProposal([5,3,1]);
  state().cycleMarker(0,5);
  openGame(daily);
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), [daily,"L1I600000001",problem.hash]);
  openGame(" #l1 e6 00000000 ");
  assert.deepEqual(savedIds(), [problem.hash,daily,"L1I600000001"]);
  assert.deepEqual(snapshot(state().problem), original);
  assert.deepEqual(state().confirmedCode, [3,2,4]);
  assert.equal(state().gamePhase, "verifier-select");
  assert.equal(state().selectedVerifierIndex, 2);
  assert.deepEqual(state().displayOrder[0], [21,25]);
  assert.equal(state().records.length, 1);
  assert.deepEqual(state().markers, {"1-4":2});
  openGame(problem.hash);
  assert.equal(state().records.length, 1);
  openGame("L1I600000001");
  assert.equal(state().currentRound, 2);
  assert.deepEqual(state().proposal, [5,3,1]);
  assert.deepEqual(state().markers, {"0-5":2});
  assert.equal(state().records.length, 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test("最近 5 局刷新后保留，第 6 局成功加载后只淘汰最久未玩的进度", async t => {
  state().clearState();
  t.mock.method(globalThis, "fetch", () => { throw Error("offline"); });
  const ids = ["L1A400000001","L1B500000002","L1C600000003","L1E500000004","L1I600000005"];
  for (const id of ids) openGame(id);
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), [...ids].reverse());
  openGame(ids[0]);
  assert.throws(() => openGame("A4FAIL"));
  assert.deepEqual(savedIds(), [ids[0],ids[4],ids[3],ids[2],ids[1]]);
  const next = prepareGame("L1B400000003");
  assert(next.needsConfirmation);
  assert.equal(next.replacedHash, ids[1]);
  assert.equal(next.open, undefined);
  assert.deepEqual(savedIds(), [ids[0],ids[4],ids[3],ids[2],ids[1]]);
  next.confirm();
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), ["L1B400000003",ids[0],ids[4],ids[3],ids[2]]);
  assert.equal(state().resumeGame(ids[1]), false);
});

test("满档时随机开局和每日挑战均需确认，取消不抽题、不改存档，续局不受限", t => {
  state().clearState();
  const random = t.mock.method(Math, "random", () => 0.2);
  const ids = ["L1A400000001","L1B500000002","L1C600000003","L1E500000004","L1I600000005"];
  for (const id of ids) openGame(id);
  const before = new Map(storage);
  const settings = { m: 0, d: 0, n: 6 };
  for (const input of [settings, dailyHash(challengeDay()), dailyHash(challengeDay()-1), "L1A400000006"]) {
    const entry = prepareGame(input);
    assert.equal(entry.needsConfirmation, true);
    assert.equal(entry.replacedHash, ids[0]);
    assert.equal(entry.open, undefined);
  }
  assert.throws(() => prepareGame("invalid"), /题号格式不正确/);
  assert.equal(random.mock.callCount(), 0);
  assert.deepEqual(storage, before);
  const resume = prepareGame("#l1 a4 00000001");
  assert.equal(resume.needsConfirmation, false);
  resume.open();
  const next = prepareGame(settings);
  assert.equal(next.replacedHash, ids[1]);
  next.confirm();
  assert.match(state().hash, /^L1A6/);
  assert.deepEqual(savedIds().slice(1), [ids[0],ids[4],ids[3],ids[2]]);
  state().clearState();
});

test("删除指定存档后刷新仍生效，保留其他局的顺序和进度", async () => {
  state().clearState();
  const first = "L1A400000001";
  const daily = dailyHash(challengeDay() - 1);
  const last = "L1B500000002";
  openGame(first);
  state().cycleMarker(2, 5);
  state().confirmCode();
  state().selectVerifier(0);
  state().testVerifier();
  openGame(daily);
  openGame(last);
  state().setProposal([2, 4, 3]);
  const progress = dailyProgress(challengeDay());

  state().deleteSave(daily);
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), [last, first]);
  assert.deepEqual(state().proposal, [2, 4, 3]);
  assert.equal(state().resumeGame(daily), false);
  assert.deepEqual(dailyProgress(challengeDay()), progress);

  state().deleteSave("#l1 b5 00000002");
  await restore(storage.get(key));
  assert.equal(state().phase, "idle");
  assert.equal(state().problem, null);
  assert.deepEqual(savedIds(), [first]);
  assert.equal(state().resumeGame(first), true);
  assert.deepEqual(state().markers, {"2-5": 2});
  assert.equal(state().records.length, 1);

  state().deleteSave(first);
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), []);
  openGame(first);
  assert.deepEqual(state().markers, {});
  assert.deepEqual(state().records, []);
  state().clearState();
});

test("删除满档中的一局后可直接开新题，删除暂停局不会清空已结束的对局", () => {
  state().clearState();
  const ids = ["L1A400000001","L1B500000002","L1C600000003","L1E500000004","L1I600000005"];
  for (const id of ids) openGame(id);
  state().deleteSave(ids[2]);
  const next = prepareGame("L1B400000003");
  assert.equal(next.needsConfirmation, false);
  next.open();
  store.setState({phase: "solved"});
  state().deleteSave(ids[0]);
  assert.deepEqual(savedIds(), [ids[4],ids[3],ids[1]]);
  assert.equal(state().phase, "solved");
  assert.equal(state().hash, "L1B400000003");
  state().clearState();
});

test("答错后结束当前轮并单独记惩罚轮，未提问时连续答错每次只加一轮", async () => {
  state().clearState();
  const daily = dailyHash(challengeDay());
  openGame(daily);
  const [a,b,c] = state().problem.secretCode;
  const wrong = [a%5+1,b,c];
  state().setProposal([2,3,4]);
  state().confirmCode();
  state().selectVerifier(0);
  state().testVerifier();
  state().selectVerifier(1);
  state().cycleMarker(2, 4);
  for (const n of [1,2]) {
    assert.equal(state().submitFinalAnswer(wrong), false);
    assert.equal(state().penaltyRounds, n);
    assert.equal(state().currentRound, n + 2);
    assert.equal(state().gamePhase, "code-input");
    assert.deepEqual(summarizeResult(state().problem, state().records, n, state().penaltyRoundNumbers).player,
      {rounds: 1+n, questions: 1});
  }
  await restore(storage.get(key));
  assert.equal(state().penaltyRounds, 2);
  assert.deepEqual(state().penaltyRoundNumbers, [2, 3]);
  assert.equal(state().currentRound, 4);
  assert.equal(state().records.length, 1);
  assert.equal(state().confirmedCode, null);
  assert.equal(state().selectedVerifierIndex, null);
  assert.equal(state().markers["2-4"], 2);
  assert.equal(state().testVerifier(), null);
  state().confirmCode();
  state().selectVerifier(0);
  assert.notEqual(state().testVerifier(), null);
  assert.equal(state().records[1].round, 4);
  openGame("L1A400000001");
  assert.equal(state().penaltyRounds, 0);
  assert.deepEqual(state().penaltyRoundNumbers, []);
  await restore(storage.get(key));
  openGame(daily);
  assert.equal(state().penaltyRounds, 2);
  assert.equal(state().submitFinalAnswer([0,0,0]), false);
  assert.equal(state().submitFinalAnswer([a,b,c]), true);
  store.setState({phase: "solved"});
  assert.equal(state().submitFinalAnswer(wrong), false);
  await restore(storage.get(key));
  assert.equal(state().penaltyRounds, 2);
  assert.deepEqual(state().penaltyRoundNumbers, [2, 3]);
  openGame(daily);
  assert.equal(state().penaltyRounds, 0);
  state().clearState();
});

test("上次答错的数字按局保存，续局能恢复且不会改变测试密码", async () => {
  state().clearState();
  state().setProblem(problem);
  state().setProposal([2, 3, 4]);
  const [a,b,c] = problem.secretCode;
  const attempt = [a%5+1,b,c];
  assert.equal(state().submitFinalAnswer(attempt), false);
  openGame("L1A400000001");
  assert.equal(state().lastAttempt, null);
  await restore(storage.get(key));
  openGame(problem.hash);
  assert.deepEqual(state().lastAttempt, attempt);
  assert.equal(state().penaltyRounds, 1);
  assert.deepEqual(state().proposal, [2, 3, 4]);
  const oldSave = JSON.parse(storage.get(key));
  assert.deepEqual(state().penaltyRoundNumbers, [1]);
  assert.equal(state().currentRound, 2);
  delete oldSave.state.penaltyRoundNumbers;
  await restore(JSON.stringify(oldSave));
  assert.equal(state().penaltyRounds, 1);
  assert.deepEqual(state().penaltyRoundNumbers, []);
  delete oldSave.state.penaltyRounds;
  await restore(JSON.stringify(oldSave));
  assert.equal(state().penaltyRounds, 0);
  assert.deepEqual(state().lastAttempt, attempt);
  state().clearState();
});

test("答错仍可继续，答对和查看答案只移除当前局，复盘不会让它重新出现", async () => {
  state().clearState();
  for (const id of ["L1A400000001","L1B500000002","L1C600000003"]) openGame(id);
  const [a,b,c] = state().problem.secretCode;
  assert.equal(state().submitFinalAnswer([a%5+1,b,c]), false);
  assert.equal(savedIds().length, 3);
  for (const phase of ["solved","failed"]) {
    const before = savedIds();
    store.setState({phase});
    state().cycleMarker(0,2);
    await restore(storage.get(key));
    assert.deepEqual(savedIds(), before.slice(1));
    assert.equal(state().resumeGame(before[0]), false);
    openGame(before[1]);
    assert.deepEqual(savedIds(), before.slice(1));
  }
  store.setState({phase:"solved"});
  assert.deepEqual(savedIds(), []);
});

test("混合存档忽略旧题号，同时保留本地和每日挑战的进度", async () => {
  state().clearState();
  const daily = dailyHash(challengeDay() - 1);
  openGame(daily);
  state().cycleMarker(0,3);
  openGame("L1B500000002");
  state().setProposal([4,3,2]);
  const file = JSON.parse(storage.get(key));
  const old = { ...file.state, hash: "B5ABC123" };
  file.state.paused.unshift({ ...old, paused: undefined });
  await restore(JSON.stringify(file));
  assert.deepEqual(savedIds(), ["L1B500000002",daily]);
  assert.deepEqual(state().proposal, [4,3,2]);
  await restore(JSON.stringify({ ...file, state: old }));
  assert.deepEqual(savedIds(), [daily]);
  openGame(daily);
  assert.deepEqual(state().markers, {"0-3":2});
  state().clearState();
});

test("旧单局存档可继续，损坏、重复和已结束的暂停记录单独跳过", async () => {
  state().clearState();
  openGame("L1A400000001");
  const prior = JSON.parse(storage.get(key));
  delete prior.state.paused;
  await restore(JSON.stringify(prior));
  assert.deepEqual(savedIds(), ["L1A400000001"]);
  openGame("L1B500000002");
  const file = JSON.parse(storage.get(key));
  const [good] = file.state.paused;
  file.state.paused = [null, {...good,lawIds:[12345]}, {...good,phase:"failed"}, good, good];
  file.state.ind = [];
  await restore(JSON.stringify(file));
  assert.deepEqual(savedIds(), ["L1A400000001"]);
  assert.equal(state().resumeGame("L1A400000001"), true);
  assert.deepEqual(savedIds(), ["L1A400000001"]);
  state().clearState();
});

test("答错仍可推理，答对或揭晓后锁定对局，复盘标记可保存", async () => {
  for (const phase of ["solved", "failed"]) {
    state().setProblem(problem);
    assert.equal(state().submitFinalAnswer([1, 1, 1]), false);
    state().confirmCode();
    state().selectVerifier(0);
    assert.notEqual(state().testVerifier(), null);
    state().selectVerifier(1);
    store.setState({ phase });

    const checkLocked = () => {
      const before = state();
      assert.equal(state().testVerifier(), null);
      assert.equal(state().submitFinalAnswer(problem.secretCode), false);
      state().setProposal([4, 4, 4]);
      state().confirmCode();
      state().selectVerifier(2);
      state().backToCodeInput();
      state().nextRound();
      assert.equal(state(), before);
    };
    checkLocked();
    state().cycleMarker(0, 2);
    await restore(storage.get(key));
    assert.equal(state().phase, phase);
    assert.equal(state().markers["0-2"], 2);
    assert.equal(state().records.length, 1);
    checkLocked();
  }
});

test("损坏的题目或未知验证器不会进入游戏，越界选择不会破坏进度", async () => {
  state().setProblem(problem);
  const save = JSON.parse(storage.get(key));
  const withPatch = patch => JSON.stringify({ ...save, state: { ...save.state, ...patch } });
  for (const bad of [{ ind: [] }, { hash: null }, { lawIds: [999, 81, 3, 118, 55, 135] },
    { lawIds: ["constructor", 81, 3, 118, 55, 135] }]) {
    await restore(withPatch(bad));
    assert.equal(state().phase, "idle");
    assert.equal(store.persist.hasHydrated(), true);
  }
  await restore(withPatch({ selectedVerifierIndex: 99, records: [null] }));
  assert.equal(state().phase, "playing");
  assert.equal(state().selectedVerifierIndex, null);
  assert.deepEqual(state().records, []);
});

test("损坏的 JSON 可以重新开局，存储写入失败不打断当前游戏", async () => {
  await restore("{");
  assert.equal(state().phase, "idle");
  assert.equal(store.persist.hasHydrated(), true);
  const write = window.localStorage.setItem;
  let warnings = 0;
  window.alert = () => warnings++;
  window.localStorage.setItem = () => { throw new Error("quota"); };
  try {
    state().setProblem(problem);
    state().setProposal([2, 2, 3]);
    assert.equal(warnings, 1);
    assert.deepEqual(state().proposal, [2, 2, 3]);
  } finally {
    window.localStorage.setItem = write;
  }
});
