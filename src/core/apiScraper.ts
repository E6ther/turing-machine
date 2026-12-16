import type { ApiResponse } from "./types";
import { normalizeHash } from "./puzzleLink";

export interface GameSettings {
  m: number;
  d: number;
  n: number;
}

function generateUUID(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
    if (typeof crypto.getRandomValues === "function") {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = (b: number) => b.toString(16).padStart(2, "0");
      return (
        hex(bytes[0]) + hex(bytes[1]) + hex(bytes[2]) + hex(bytes[3]) + "-" +
        hex(bytes[4]) + hex(bytes[5]) + "-" +
        hex(bytes[6]) + hex(bytes[7]) + "-" +
        hex(bytes[8]) + hex(bytes[9]) + "-" +
        hex(bytes[10]) + hex(bytes[11]) + hex(bytes[12]) + hex(bytes[13]) + hex(bytes[14]) + hex(bytes[15])
      );
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const API_URL = import.meta.env.PROD
  ? "https://turing-api.e6ther.workers.dev/api/api.php"
  : "/api/api.php";
const TIMEOUT_MS = 5000;

export class ConnectionError extends Error {}

async function fetchApi(params: URLSearchParams, signal?: AbortSignal): Promise<ApiResponse> {
  // 线上由 Worker 生成 UUID，本地 Vite 代理直接转发请求。
  if (import.meta.env.DEV) params.set("uuid", generateUUID());

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}?${params}`, {
      signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
    });
    if (!res.ok) throw new Error(`题库服务异常（HTTP ${res.status}）`);
    const data: ApiResponse = await res.json();
    if (data?.status !== "ok") {
      throw new Error(params.has("h") ? "未找到该题，请核对题号" : "题库未返回可用题目");
    }
    return data;
  } catch (error) {
    // 切换页面或取消加载时保持原来的取消行为。
    if (signal?.aborted) throw error;
    if (controller.signal.aborted) {
      throw new ConnectionError(`请求超时（${TIMEOUT_MS / 1000} 秒）`, { cause: error });
    }
    if (error instanceof TypeError) throw new ConnectionError("无法连接到官方题库", { cause: error });
    if (error instanceof SyntaxError) throw new Error("题库返回的数据格式异常", { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRandomProblem(settings?: GameSettings, signal?: AbortSignal): Promise<ApiResponse> {
  const params = settings
    ? new URLSearchParams({ m: String(settings.m), d: String(settings.d), n: String(settings.n) })
    : new URLSearchParams({ s: "0" });
  return fetchApi(params, signal);
}

export async function fetchProblemByHash(hash: string, signal?: AbortSignal): Promise<ApiResponse> {
  const h = normalizeHash(hash);
  const data = await fetchApi(new URLSearchParams({ h }), signal);
  if (typeof data.hash !== "string" || normalizeHash(data.hash) !== h) {
    throw new Error("返回的题号与请求不一致");
  }
  return data;
}
