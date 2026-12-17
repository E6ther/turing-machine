import type { Code, Problem, TestRecord } from "./types";
import { MODES, DIFFICULTIES } from "./constants";
import { challengeDate, parseDailyHash } from "./daily";
import { normalizeHash, puzzleLink } from "./puzzleLink";

type Cell = boolean | null | "penalty";
interface RoundRow {
  round: number;
  proposal: Code | null;
  cells: Cell[];
}

// 历史记录、结算和分享使用同一份轮次顺序，不为惩罚虚构测试密码或提问。
export function roundHistory(records: TestRecord[], count: number, penaltyRoundNumbers: number[] = []) {
  const rows = new Map<number, RoundRow>();
  for (const { round, proposal, cardIndex, result } of records) {
    let row = rows.get(round);
    if (!row) {
      row = { round, proposal, cells: Array<Cell>(count).fill(null) };
      rows.set(round, row);
    }
    row.cells[cardIndex] = result;
  }
  for (const round of penaltyRoundNumbers) {
    rows.set(round, { round, proposal: null, cells: Array<Cell>(count).fill("penalty") });
  }
  return [...rows.values()].sort((a, b) => a.round - b.round);
}

export function summarizeResult(problem: Problem, records: TestRecord[], penaltyRounds = 0, penaltyRoundNumbers: number[] = []) {
  const rounds = roundHistory(records, problem.verifiers.length, penaltyRoundNumbers);
  // 极限和噩梦模式在结算时将基础提问次数上调 50%。
  const questions = problem.mode === 0 ? problem.par : Math.ceil(problem.par * 1.5);
  const machine = { rounds: Math.ceil(questions / 3), questions };
  // 未提问的新一轮不计分。旧存档只有惩罚总数时也按原成绩结算。
  const player = { rounds: rounds.filter(row => row.proposal !== null).length + penaltyRounds, questions: records.length };
  const roundLead = machine.rounds - player.rounds;
  const questionLead = machine.questions - player.questions;
  // 先比轮数，同轮再比提问数。与图灵机成绩相同也算胜利。
  const won = roundLead > 0 || (roundLead === 0 && questionLead >= 0);
  const comparison = roundLead
    ? `密码正确！你比图灵机${roundLead > 0 ? "少" : "多"}用了 ${Math.abs(roundLead)} 轮。`
    : questionLead
      ? `密码正确！同样用了 ${player.rounds} 轮，你${questionLead > 0 ? "少" : "多"}问了 ${Math.abs(questionLead)} 次。`
      : "密码正确！轮数和提问次数都与图灵机相同。";

  return { player, machine, won, comparison, penaltyRounds, rounds };
}

export function shareResult(problem: Problem, result: ReturnType<typeof summarizeResult>) {
  const { hash, mode, difficulty, verifiers } = problem;
  const day = parseDailyHash(hash);
  const { player, machine, rounds, won, penaltyRounds } = result;
  const penalty = penaltyRounds > 0 ? `（含惩罚 ${penaltyRounds} 轮）` : "";
  const grid = rounds.map(({ cells }) =>
    cells.map(cell => cell === "penalty" ? "🟧" : cell === null ? "⬜" : cell ? "🟩" : "🟥").join("")
  );
  return [
    day === null ? `🤖 Turing Machine #${normalizeHash(hash)}` : `📅 每日挑战 · ${challengeDate(day)}`,
    won ? "🎉 我打败了图灵机！" : "😎 这次图灵机赢了！",
    "",
    `${MODES[mode]}模式 · ${DIFFICULTIES[difficulty]}难度 · ${verifiers.length} 个验证器`,
    "",
    `🙋 我：${player.rounds} 轮 ${player.questions} 问${penalty}`,
    `🤖 图灵机：${machine.rounds} 轮 ${machine.questions} 问`,
    "",
    ...grid,
    "",
    won ? "你能比我更快吗？" : "你能打败它吗？",
    puzzleLink(hash),
  ].join("\n");
}
