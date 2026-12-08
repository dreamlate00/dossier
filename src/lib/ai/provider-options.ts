import { AiProvider } from "@/generated/prisma/enums";

/** The provider cards in Settings → AI provider (SET-1), as in the prototype's `PROVIDERS`. */
export const PROVIDER_OPTIONS: readonly {
  value: AiProvider;
  name: string;
  /** Who receives the data, for the privacy notes; null when it's whoever runs the server. */
  vendor: string | null;
  description: string;
  tag: string;
  /** Runs on the user's own hardware: no notes about data leaving, and one AI job at a time. */
  local: boolean;
  /** Filled in when the card is picked; empty means "type your server's address". */
  defaultUrl: string;
  urlPlaceholder: string;
  /** Shown under the address. */
  urlHint?: string;
  defaultModel: string;
  /** The key field, if the card has one; `hint` says when it's needed. */
  apiKey: { label: string; hint?: string } | null;
}[] = [
  {
    value: AiProvider.LOCAL,
    name: "本地模型",
    vendor: null,
    description: "通过 Ollama 或 llama.cpp 在你自己的硬件上运行。",
    tag: "私密 · 免费 · 较慢",
    local: true,
    defaultUrl: "http://localhost:11434",
    urlPlaceholder: "http://localhost:11434",
    urlHint:
      "Dossier 运行在 Docker 中？此时 localhost 指的是 Dossier 容器本身：本机的 Ollama 请用 http://host.docker.internal:11434，Compose 服务请用 http://ollama:11434。",
    defaultModel: "",
    apiKey: null,
  },
  {
    value: AiProvider.LMSTUDIO,
    name: "LM Studio",
    vendor: null,
    description: "在 LM Studio 中运行、位于这台电脑或你网络上的模型。",
    tag: "私密 · 免费 · 你的硬件",
    local: true,
    // Dossier runs in Docker, where localhost is its own container.
    defaultUrl: "http://host.docker.internal:1234",
    urlPlaceholder: "http://host.docker.internal:1234",
    urlHint:
      "这指向运行 Dossier Docker 的那台电脑上的 LM Studio；不使用 Docker 时请用 http://localhost:1234。连接不上？请在 LM Studio 的 Developer 标签中启动服务器，并开启 Serve on Local Network。",
    defaultModel: "",
    apiKey: { label: "API 令牌", hint: "只有在 LM Studio 服务器设置中开启了身份验证时才需要。" },
  },
  {
    value: AiProvider.OPENAI,
    name: "OpenAI 兼容",
    vendor: null,
    description: "任何支持 OpenAI API 的服务器，托管的或在你网络中的。",
    tag: "自带端点",
    local: false,
    defaultUrl: "",
    urlPlaceholder: "https://api.openai.com/v1",
    defaultModel: "",
    apiKey: { label: "API 密钥" },
  },
  {
    value: AiProvider.ANTHROPIC,
    name: "Anthropic",
    vendor: "Anthropic",
    description: "通过你自己的 API 密钥使用 Claude 模型。",
    tag: "托管 · 按使用付费",
    local: false,
    defaultUrl: "https://api.anthropic.com",
    urlPlaceholder: "https://api.anthropic.com",
    defaultModel: "claude-sonnet-5-5",
    apiKey: { label: "API 密钥" },
  },
  {
    value: AiProvider.MISTRAL,
    name: "Mistral",
    vendor: "Mistral",
    description: "通过你自己的 API 密钥使用 Mistral 的模型。",
    tag: "托管 · 按使用付费",
    local: false,
    defaultUrl: "https://api.mistral.ai/v1",
    urlPlaceholder: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-2603",
    apiKey: { label: "API 密钥" },
  },
];

export function providerOption(provider: AiProvider) {
  return PROVIDER_OPTIONS.find((option) => option.value === provider)!;
}

/** What one AI request may take, in seconds, unless Settings or DOSSIER_AI_TIMEOUT_SECONDS says otherwise. */
export const DEFAULT_TIMEOUT_SECONDS = {
  // Generous: a local model on a laptop can take minutes for a cover letter, and loading one a while too.
  local: 300,
  hosted: 120,
} as const;

/** The timeout Settings → AI provider takes (public issue 118): from 5 seconds to an hour. */
export const AI_TIMEOUT_LIMITS = { min: 5, max: 3_600 } as const;

/** The provider's own timeout, in seconds. */
export const defaultTimeoutSeconds = (provider: AiProvider): number =>
  providerOption(provider).local ? DEFAULT_TIMEOUT_SECONDS.local : DEFAULT_TIMEOUT_SECONDS.hosted;

/** What people see when a saved key can't be decrypted, e.g. after DOSSIER_SECRET changed. */
export const API_KEY_UNREADABLE = "保存的 API 密钥无法读取。请重新输入。";

/** What Settings may know about the API key: never the key itself. */
export type KeyState = "none" | "set" | "unreadable" | "env";

/** What the AI provider section starts from. */
export type AiSettingsView = {
  provider: AiProvider;
  baseUrl: string;
  model: string;
  keyState: KeyState;
  /** Saved in Settings; null for DOSSIER_AI_TIMEOUT_SECONDS's, or the provider's own. */
  timeoutSeconds: number | null;
  /** DOSSIER_AI_TIMEOUT_SECONDS, if it's set. */
  envTimeoutSeconds: number | null;
};
