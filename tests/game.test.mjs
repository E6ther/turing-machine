import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

// Use the project's TypeScript loader and an isolated, synchronous browser store.
const vite = await createServer({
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
const { summarizeResult } = await vite.ssrLoadModule("/src/core/result.ts");
const { resolveProblem } = await vite.ssrLoadModule("/src/core/machine.ts");
const { useGameStore: store } = await vite.ssrLoadModule("/src/store/gameStore.ts");
const problem = resolveProblem({
  hash: "E63 2K5 C", m: 1, d: 1, n: 6, code: 352, par: 6,
  fake: [12, 24, 7, 8, 5, 16], ind: [10, 21, 2, 14, 18, 22], law: [49, 81, 3, 118, 55, 135],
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
