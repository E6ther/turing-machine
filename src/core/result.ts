import type { Problem, TestRecord } from "./types";

type Cell = boolean | null;

export function summarizeResult(problem: Problem, records: TestRecord[]) {
  const rounds = new Map<number, Cell[]>();
  for (const record of records) {
    const row = rounds.get(record.round) ?? Array<Cell>(problem.verifiers.length).fill(null);
    row[record.cardIndex] = record.result;
    rounds.set(record.round, row);
  }

  // 接口给的是基础提问次数，极限和噩梦模式在结算时上调 50%。
  const questions = problem.mode === 0 ? problem.par : Math.ceil(problem.par * 1.5);
  const machine = { rounds: Math.ceil(questions / 3), questions };
  const player = { rounds: rounds.size, questions: records.length };
  const roundLead = machine.rounds - player.rounds;
  const questionLead = machine.questions - player.questions;
  // 先比轮数，同轮再比提问数。与图灵机成绩相同也算胜利。
  const won = roundLead > 0 || (roundLead === 0 && questionLead >= 0);
  const comparison = roundLead
    ? `密码正确！你比图灵机${roundLead > 0 ? "少" : "多"}用了 ${Math.abs(roundLead)} 轮。`
    : questionLead
      ? `密码正确！同样用了 ${player.rounds} 轮，你${questionLead > 0 ? "少" : "多"}问了 ${Math.abs(questionLead)} 次。`
      : "密码正确！轮数和提问次数都与图灵机相同。";

  return { player, machine, won, comparison, rounds: [...rounds] };
}

export function shareResult(hash: string, result: ReturnType<typeof summarizeResult>) {
  const { player, machine, rounds, won } = result;
  const grid = rounds.map(([, row]) =>
    row.map(cell => cell === null ? "⬜" : cell ? "🟩" : "🟥").join("")
  );
  return [
    `Turing Machine #${hash.replace(/\s+/g, "")}`,
    won ? "我打败了图灵机！" : "密码破解成功，这次图灵机赢了。",
    `我  ${player.rounds} 轮 ${player.questions} 问`,
    `图灵机  ${machine.rounds} 轮 ${machine.questions} 问`,
    ...grid,
  ].join("\n");
}
