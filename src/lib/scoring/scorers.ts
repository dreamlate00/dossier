// What can score postings (#274): the AI model in Settings → AI provider,
// or TypeSafe's Jev. Shared by the server and Settings → Scoring.

export const SCORERS = ["AI", "JEV"] as const;
export type Scorer = (typeof SCORERS)[number];

/** Like the job sources' keys: saved here, from DOSSIER_TYPESAFE_KEY, missing, or saved under another DOSSIER_SECRET. */
export type ScoringKeyState = "none" | "set" | "unreadable" | "env";

/** What Settings → Scoring shows: the choice and the key's state, never the key. */
export type ScoringView = { scorer: Scorer; keyState: ScoringKeyState };

export const SCORER_INFO: Record<Scorer, { name: string; description: string; tag: string }> = {
  AI: {
    name: "你的 AI 模型",
    description: "由 设置 → AI 服务 中的 AI 服务为每个职位评分，并用自己的话说明匹配理由。",
    tag: "使用你的 AI 服务",
  },
  JEV: {
    name: "TypeSafe 的 Jev",
    description: "一个擅长快速判断的模型。它回答关于职位的问题，Dossier 再根据职位原文构建评分和理由。",
    tag: "需要 TypeSafe 密钥",
  },
};

export const TYPESAFE_KEY_URL = "https://console.typesafe.ai/keys";

export const SCORING_KEY_MISSING = "请先在 设置 → 评分 中输入 TypeSafe 密钥。";
export const SCORING_KEY_UNREADABLE = "保存的 TypeSafe 密钥无法读取。请在 设置 → 评分 中重新输入。";
