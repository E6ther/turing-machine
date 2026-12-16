import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
const { localProblem } = await vite.ssrLoadModule("/src/core/localPuzzle.ts");
const { openProblem, startProblem } = await vite.ssrLoadModule("/src/core/puzzleSource.ts");
const { localPar } = await vite.ssrLoadModule("/src/core/localRules.ts");
const { resolveProblem } = await vite.ssrLoadModule("/src/core/machine.ts");
const { useGameStore: store, unfinishedGames, openGame } = await vite.ssrLoadModule("/src/store/gameStore.ts");
const { ResultPanel } = await vite.ssrLoadModule("/src/components/ResultPanel.tsx");
const problem = resolveProblem({
  hash: "E63 2K5 C", m: 1, d: 1, n: 6, code: 352, par: 6,
  fake: [12, 24, 7, 8, 5, 16], ind: [10, 21, 2, 14, 18, 22], law: [49, 81, 3, 118, 55, 135],
});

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

test("简单六卡随机开局避开颜色互换的近期卡组，指定题号不重抽", async t => {
  const recent = "turing-machine-recent-easy-six";
  storage.delete(recent);
  // 种子 0 和 174 对应颜色互换的卡组，种子 1 使用另一组卡片。
  const seeds = [0,174,1];
  t.mock.method(Math,"random",() => (seeds.shift() + 0.5) / 36 ** 6);
  const settings = {m:0,d:0,n:6};
  const first = await startProblem(settings,true);
  assert.equal(first.hash,"L1A6000000");
  assert.deepEqual(first.ind,[10,9,15,16,6,2]);
  assert.equal((await startProblem(settings,true)).hash,"L1A6000001");
  const history = storage.get(recent);
  assert.deepEqual((await openProblem(localHash(settings,174))).ind,[7,10,9,3,16,15]);
  assert.equal(storage.get(recent),history);
  storage.delete(recent);
});

test("查看答案后才展示真实规则，字母顺序不受干扰卡或排序影响", () => {
  const render = (view, puzzle) => renderToStaticMarkup(createElement(ResultPanel, {
    view, problem: puzzle, records: [], attempt: [1, 1, 1],
  }));
  const retry = render("incorrect", problem);
  assert.doesNotMatch(retry, /答案解析|正确密码|images\/laws/);
  assert.equal(retry.match(/class="confirmed-code"/g)?.length, 1);
  for (const mode of [0, 1, 2]) {
    const html = render("answer-revealed", { ...problem, mode });
    assert.equal(html.match(/class="confirmed-code"/g)?.length, 2);
    assert.match(html, /<details[^>]* open/);
    assert.deepEqual([...html.matchAll(/<img [^>]*laws\/(\d+)_Mini_CNS/g)].map(m => +m[1]), [49, 81, 3, 118, 55, 135]);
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
    const result = summarizeResult(problem, records);
    assert.deepEqual(result.machine, { rounds: 3, questions: 9 });
    assert.equal(result.won, won);
  }
  for (const [mode, questions] of [[0, 5], [1, 8], [2, 8]]) {
    assert.equal(summarizeResult({ ...problem, mode, par: 5 }, []).machine.questions, questions);
  }
});

const state = store.getState;
const key = "turing-machine-game";
async function restore(raw) {
  state().clearState();
  storage.set(key, raw);
  await store.persist.rehydrate();
}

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
  for (const bad of ["D120260229", "D120261300", "D120260431", "D12026011", "D220261217"]) {
    assert.equal(isPuzzleHash(bad), false);
  }
  assert(isPuzzleHash("D4ABC123"));
});

test("每日挑战全周使用经典标准六卡，跨日后存档、分享和搜索固定到原题", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw Error("offline"); });
  const time = Date.parse("2026-12-17T03:59:59.999+08:00");
  const clock = t.mock.method(Date, "now", () => time);
  const day = challengeDay();
  for (let i = 0; i < 7; i++) {
    const id = dailyHash(day - i);
    const p = await openProblem(id);
    assert.equal(parseDailyHash(id), day - i);
    assert.deepEqual([p.mode, p.difficulty, p.ind.length], [0, 1, 6]);
    assert.deepEqual(snapshot(p), {
      ...snapshot(localProblem(localHash({m:0,d:1,n:6},day-i))), hash:id,
    });
    checkSolution(p);
  }
  await assert.rejects(openProblem(dailyHash(day + 1)), /尚未开放/);
  const p = await openProblem("#d1 20261216");
  state().setProblem(p);
  state().confirmCode();
  state().selectVerifier(1);
  state().testVerifier();
  clock.mock.mockImplementation(() => time + 1);
  assert.equal(dailyHash(challengeDay()), "D120261217");
  await restore(storage.get(key));
  assert.deepEqual(snapshot(state().problem), snapshot(p));
  assert.equal(state().records.length, 1);
  window.location = {origin:"https://example.org"};
  const text = shareResult(p, summarizeResult(p, state().records));
  assert.match(text, /每日挑战 · 2026-12-16/);
  assert(text.endsWith("https://example.org/?h=D120261216"));
  const link = new URL(text.split("\n").at(-1));
  assert.deepEqual(snapshot(await openProblem(link.searchParams.get("h"))), snapshot(p));
  assert.equal((await openProblem(dailyHash(challengeDay()))).hash,"D120261217");
  assert.equal(fetch.mock.callCount(), 0);
});

test("每日完成状态按题目日期去重，隔天保留连续记录，错过一天后重新计算", () => {
  storage.clear();
  const day = challengeDay();
  assert.deepEqual(dailyProgress(day), {solved:false,streak:0});
  completeDaily(day - 1);
  assert.deepEqual(dailyProgress(day), {solved:false,streak:1});
  completeDaily(day);
  completeDaily(day);
  assert.deepEqual(dailyProgress(day), {solved:true,streak:2});
  assert.deepEqual(dailyProgress(day + 2), {solved:false,streak:0});
  completeDaily(day + 2);
  assert.deepEqual(dailyProgress(day + 2), {solved:true,streak:1});
  storage.clear();
});

test("L1 题号、链接、战绩和存档跨设备还原，不访问取题接口", async t => {
  const fetch = t.mock.method(globalThis,"fetch",() => {throw Error("offline");});
  window.location = {origin:"https://example.org"};
  const p = await openProblem(" #l1f6 abc123 ");
  assert.deepEqual(snapshot(p),{
    hash:"L1F6ABC123",mode:1,difficulty:2,ind:[42,21,26,6,36,33],
    verifiers:[115,81,25,38,57,37],secretCode:[1,3,5],par:9,fake:[11,2,24,22,19,15],
  });
  const link = puzzleLink(p.hash);
  assert.equal(link,"https://example.org/?h=L1F6ABC123");
  assert.equal(gamePath(p.hash),"/game?h=L1F6ABC123");
  assert(shareResult(p,summarizeResult(p,[])).endsWith(link));
  state().setProblem(p);
  state().confirmCode();
  state().selectVerifier(0);
  state().testVerifier();
  await restore(storage.get(key));
  assert.deepEqual(snapshot(state().problem),snapshot(p));
  assert.equal(state().records.length,1);
  const fresh = await startProblem({m:2,d:0,n:6},true);
  assert.deepEqual(snapshot(await openProblem(fresh.hash)),snapshot(fresh));
  storage.clear();
  assert.deepEqual(snapshot(await openProblem(new URL(link).searchParams.get("h"))),snapshot(p));
  for (const bad of ["L2F6ABC123","L1A3000000","L1A4000","L1F6ABC12!","L1A40000000"]) {
    assert(!isPuzzleHash(bad));
    await assert.rejects(openProblem(bad));
  }
  assert.equal(fetch.mock.callCount(),0);
});

test("官方题号和随机开局仍由接口提供题目与 PAR", async t => {
  const api = {status:"ok",hash:"B4B QDB",m:0,d:1,n:4,par:9,ind:[18,21,2,11],law:[56,81,25,89],code:111};
  const fetch = t.mock.method(globalThis,"fetch",async () => Response.json(api));
  assert.equal((await openProblem("#b4b qdb")).par,9);
  assert.equal((await startProblem({m:0,d:1,n:4},false)).hash,api.hash);
  assert.match(fetch.mock.calls[0].arguments[0],/\?h=B4BQDB/);
  assert.match(fetch.mock.calls[1].arguments[0],/m=0&d=1&n=4/);
});

const connectionHint = "无法连接到官方题库，请检查网络连接稍后重试。\n或在游戏设置中选择「本地生成」开始新题。";

test("官方开局和按题号取题都在 5 秒超时，并提示使用本地模式", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const fetch = t.mock.method(globalThis, "fetch", (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  const random = startProblem({ m: 1, d: 2, n: 5 }, false);
  const search = openProblem("#b4b qdb");
  const signals = fetch.mock.calls.map(call => call.arguments[1].signal);
  t.mock.timers.tick(4999);
  assert.deepEqual(signals.map(s => s.aborted), [false, false]);
  t.mock.timers.tick(1);
  assert.deepEqual(signals.map(s => s.aborted), [true, true]);
  await assert.rejects(random, { message: connectionHint });
  await assert.rejects(search, { message: connectionHint });
});

test("取消分享页取题不报超时，接口失败不暴露响应正文", async t => {
  const fetch = t.mock.method(globalThis, "fetch", (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  const controller = new AbortController();
  const pending = openProblem("B4BQDB", controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  fetch.mock.mockImplementation(async () => new Response("<html>gateway</html>", { status: 502 }));
  await assert.rejects(openProblem("B4BQDB"), error => {
    assert.match(error.message, /HTTP 502/);
    assert.match(error.message, /请稍后重试。\n或在游戏设置中选择「本地生成」开始新题。/);
    assert.doesNotMatch(error.message, /gateway|超时/);
    return true;
  });
  fetch.mock.mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
  await assert.rejects(openProblem("B4BQDB"), { message: connectionHint });
  await assert.rejects(openProblem("invalid"), { message: "题号格式不正确" });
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
  assert.deepEqual(state().displayOrder[0], [10, 12]);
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

test("官方、本地和每日挑战按最近游玩顺序保留，离线续局恢复完整进度", async t => {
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
  await openGame("L1I6000001");
  state().nextRound();
  state().setProposal([5,3,1]);
  state().cycleMarker(0,5);
  await openGame(daily);
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), [daily,"L1I6000001","E632K5C"]);
  await openGame(" #e63 2K5 C ");
  assert.deepEqual(savedIds(), ["E632K5C",daily,"L1I6000001"]);
  assert.deepEqual(snapshot(state().problem), original);
  assert.deepEqual(state().confirmedCode, [3,2,4]);
  assert.equal(state().gamePhase, "verifier-select");
  assert.equal(state().selectedVerifierIndex, 2);
  assert.deepEqual(state().displayOrder[0], [10,12]);
  assert.equal(state().records.length, 1);
  assert.deepEqual(state().markers, {"1-4":2});
  await openGame("E632K5C");
  assert.equal(state().records.length, 1);
  await openGame("L1I6000001");
  assert.equal(state().currentRound, 2);
  assert.deepEqual(state().proposal, [5,3,1]);
  assert.deepEqual(state().markers, {"0-5":2});
  assert.equal(state().records.length, 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test("最近 5 局刷新后保留，第 6 局成功加载后只淘汰最久未玩的进度", async t => {
  state().clearState();
  t.mock.method(globalThis, "fetch", () => { throw Error("offline"); });
  const ids = ["L1A4000001","L1B5000002","L1C6000003","L1E5000004","L1I6000005"];
  for (const id of ids) await openGame(id);
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), [...ids].reverse());
  await openGame(ids[0]);
  await assert.rejects(openGame("A4FAIL"));
  assert.deepEqual(savedIds(), [ids[0],ids[4],ids[3],ids[2],ids[1]]);
  await openGame("L1B4000003");
  await restore(storage.get(key));
  assert.deepEqual(savedIds(), ["L1B4000003",ids[0],ids[4],ids[3],ids[2]]);
  assert.equal(state().resumeGame(ids[1]), false);
});

test("答错仍可继续，答对和查看答案只移除当前局，复盘不会让它重新出现", async () => {
  state().clearState();
  for (const id of ["L1A4000001","L1B5000002","L1C6000003"]) await openGame(id);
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
    await openGame(before[1]);
    assert.deepEqual(savedIds(), before.slice(1));
  }
  store.setState({phase:"solved"});
  assert.deepEqual(savedIds(), []);
});

test("取消取题后迟到的响应不会占用存档或覆盖刚恢复的对局", async t => {
  state().clearState();
  await openGame("L1A4000001");
  await openGame("L1B5000002");
  const { promise, resolve } = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", () => promise);
  const controller = new AbortController();
  const pending = openGame("B4BQDB",controller.signal);
  controller.abort();
  await openGame("L1A4000001");
  resolve(Response.json({status:"ok",hash:"B4BQDB",m:0,d:1,n:4,par:5,ind:[18,21,2,11],law:[56,81,25,89],code:111}));
  await pending;
  assert.deepEqual(savedIds(), ["L1A4000001","L1B5000002"]);
  state().clearState();
});

test("旧单局存档可继续，损坏、重复和已结束的暂停记录单独跳过", async () => {
  state().clearState();
  await openGame("L1A4000001");
  const prior = JSON.parse(storage.get(key));
  delete prior.state.paused;
  await restore(JSON.stringify(prior));
  assert.deepEqual(savedIds(), ["L1A4000001"]);
  await openGame("L1B5000002");
  const file = JSON.parse(storage.get(key));
  const [good] = file.state.paused;
  file.state.paused = [null, {...good,lawIds:[12345]}, {...good,phase:"failed"}, good, good];
  file.state.ind = [];
  await restore(JSON.stringify(file));
  assert.deepEqual(savedIds(), ["L1A4000001"]);
  assert.equal(state().resumeGame("L1A4000001"), true);
  assert.deepEqual(savedIds(), ["L1A4000001"]);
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
