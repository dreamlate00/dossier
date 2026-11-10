import { beforeEach, describe, expect, it, vi } from "vitest";

import { AiError } from "@/lib/ai/errors";
import { MockProvider } from "@/lib/ai/providers/mock";
import { demoProfile } from "@/lib/demo-profile";

import type { ScoringConfig } from "./config";
import { loadPostingScorer, scoringProblem } from "./index";

const state = vi.hoisted(() => ({
  config: { scorer: "AI", saved: false, key: null, keyState: "none" } as ScoringConfig,
  aiReady: true,
  provider: null as unknown,
}));

vi.mock("./config", async (importOriginal) => ({ ...(await importOriginal<typeof import("./config")>()), loadScoringConfig: async () => state.config }));
vi.mock("@/lib/ai/config", () => ({ isAiConfigured: async () => state.aiReady }));
vi.mock("@/lib/ai", () => ({ getAiProvider: async () => state.provider }));
vi.mock("@/lib/ai/task-options", () => ({ loadTaskOptions: async () => ({ creativity: "BALANCED", strict: true, language: null }) }));
vi.mock("@/lib/usage-data", () => ({ recordUsage: vi.fn() }));
vi.mock("./jev", () => ({ scoreWithJev: vi.fn(async () => ({ data: { score: 80, reasons: ["Covers: Figma"], redFlags: [] }, scoredWith: "score-posting-jev@1 (jev-1.14.0)" })) }));

const { scoreWithJev } = await import("./jev");
const { recordUsage } = await import("@/lib/usage-data");

const profile = demoProfile();
const posting = { title: "Designer", company: "Ledgerly", place: "Amsterdam", remote: false, salary: "", description: "You know Figma." };
const signal = new AbortController().signal;

beforeEach(() => {
  state.config = { scorer: "AI", saved: false, key: null, keyState: "none" };
  state.aiReady = true;
  vi.mocked(scoreWithJev).mockClear();
});

describe("scoringProblem (#274)", () => {
  it("asks for an AI provider, or for Jev's key, whichever scores", async () => {
    expect(await scoringProblem()).toBeNull();
    state.aiReady = false;
    expect(await scoringProblem()).toBe("请先在 设置 → AI 服务 中选择 AI 服务。");

    state.config = { scorer: "JEV", saved: true, key: null, keyState: "none" };
    expect(await scoringProblem()).toBe("请先在 设置 → 评分 中输入 TypeSafe 密钥。");
    expect(await scoringProblem({ ...state.config, key: "ts", keyState: "set" })).toBeNull();
  });
});

describe("loadPostingScorer", () => {
  it("scores with Jev and its key once chosen, without the AI provider", async () => {
    state.config = { scorer: "JEV", saved: true, key: "ts", keyState: "set" };
    state.aiReady = false;
    const score = await loadPostingScorer();
    expect(await score(posting, profile, signal)).toEqual({ data: { score: 80, reasons: ["Covers: Figma"], redFlags: [] }, scoredWith: "score-posting-jev@1 (jev-1.14.0)" });
    // Jev's tokens go to the Usage screen (#290).
    expect(scoreWithJev).toHaveBeenCalledWith(posting, profile, { key: "ts", signal, onUsage: recordUsage });
  });

  it("scores with the AI model's score-posting otherwise, keeping its prompt version", async () => {
    const provider = new MockProvider({ reply: () => ({ score: 72, reasons: ["Knows Figma."], redFlags: [] }) });
    state.provider = provider;
    const score = await loadPostingScorer();
    expect(await score(posting, profile, signal)).toEqual({ data: { score: 72, reasons: ["Knows Figma."], redFlags: [] }, scoredWith: "score-posting@2" });
    expect(provider.calls[0].messages[0].content).toContain("Ledgerly: Designer");
    expect(scoreWithJev).not.toHaveBeenCalled();
  });

  it("fails with what's missing", async () => {
    state.aiReady = false;
    await expect(loadPostingScorer()).rejects.toThrow(new AiError("config", "请先在 设置 → AI 服务 中选择 AI 服务。"));
    state.config = { scorer: "JEV", saved: true, key: null, keyState: "unreadable" };
    await expect(loadPostingScorer()).rejects.toThrow("保存的 TypeSafe 密钥无法读取。请在 设置 → 评分 中重新输入。");
  });
});
