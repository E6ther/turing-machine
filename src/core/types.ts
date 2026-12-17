export type Code = [number, number, number];

export interface CriteriaCard {
  id: number;
  name: string;
  candidates: { lawId: number; desc: string }[];
}

export interface ActiveVerifier {
  lawId: number;
  fn: (code: Code) => boolean;
}

export interface GameSettings {
  m: number;
  d: number;
  n: number;
}

export interface Problem {
  secretCode: Code;
  verifiers: ActiveVerifier[];
  ind: number[];
  mode: number;
  difficulty: number;
  fake?: number[];
  hash: string;
  par: number;
}

export interface TestRecord {
  round: number;
  proposal: Code;
  cardIndex: number;
  result: boolean;
}
