"use client";

import { RadioGroup } from "radix-ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { AiProvider } from "@/generated/prisma/enums";
import { AI_TIMEOUT_LIMITS, API_KEY_UNREADABLE, defaultTimeoutSeconds, PROVIDER_OPTIONS, providerOption, type AiSettingsView } from "@/lib/ai/provider-options";
import { cn } from "@/lib/cn";
import { useAutosave } from "@/hooks/use-autosave";

import { listAiModels, saveAiProvider, saveAiTimeout, saveApiKey, testAiConnection } from "./actions";
import { SettingsSectionIntro } from "./settings-screen";

type Connection =
  | { status: "untested" }
  | { status: "testing" }
  | { status: "connected"; model: string; seconds: number }
  | { status: "failed"; message: string };

type ModelList = { loading: true } | { loading: false; models: string[]; problem: string | null };

const toModelList = (result: Awaited<ReturnType<typeof listAiModels>>): ModelList =>
  result.ok ? { loading: false, ...result.data } : { loading: false, models: [], problem: result.error };

const OTHER_MODEL = "__other";
const looksLikeUrl = (value: string) => /^https?:\/\/\S+$/i.test(value.trim());

/** What a hosted model is sent (profileForPrompt and the tasks in src/lib/ai/tasks; PRIVACY.md). */
const SENT_TO_HOSTED =
  "你的档案（不含联系方式）、你的补充信息、你添加的职位描述与为每份申请提供的补充信息，以及微调时发送的草稿和对话消息。导入简历会发送其全文，包括联系方式。连接 Gmail 后，还会发送它读取或回复的每封邮件，以及同一邮件串中较早的邮件。你在申请上保留的备注绝不会被发送。";

/**
 * Settings → AI provider (E6-3, SET-1, SET-2). Each field saves on its own:
 * picking a card or a model right away, typing once you pause. The key is
 * saved when you leave its field and never shown again.
 */
export function AiProviderSection({ initial }: { initial: AiSettingsView }) {
  const track = useTrackSave();
  const [provider, setProvider] = useState(initial.provider);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  const [model, setModel] = useState(initial.model);
  const [keyState, setKeyState] = useState(initial.keyState);
  const [keyInput, setKeyInput] = useState("");
  const [otherModel, setOtherModel] = useState(false);
  const [urlLeft, setUrlLeft] = useState(false);
  const [connection, setConnection] = useState<Connection>({ status: "untested" });
  const [modelList, setModelList] = useState<ModelList>({ loading: true });
  const [timeoutInput, setTimeoutInput] = useState(initial.timeoutSeconds === null ? "" : String(initial.timeoutSeconds));
  const [timeoutProblem, setTimeoutProblem] = useState(false);
  const savedTimeout = useRef(initial.timeoutSeconds);
  const option = providerOption(provider);
  // What an empty Timeout means: the environment's, or the card's own.
  const fallbackTimeout = initial.envTimeoutSeconds ?? defaultTimeoutSeconds(provider);

  const reloadModels = () => {
    setModelList({ loading: true });
    void listAiModels({}).then((result) => setModelList(toModelList(result)));
  };

  // The list for what's saved when the page opens.
  useEffect(() => {
    let current = true;
    void listAiModels({}).then((result) => {
      if (current) setModelList(toModelList(result));
    });
    return () => {
      current = false;
    };
  }, []);

  // SET-2: any change to the provider fields means the last test no longer counts.
  const changed = () => setConnection({ status: "untested" });

  const fields = useMemo(() => ({ provider, baseUrl, model }), [provider, baseUrl, model]);
  const savedServer = useRef(`${initial.provider} ${initial.baseUrl}`);
  const { flush } = useAutosave(fields, async (value) => {
    const result = await track(saveAiProvider(value));
    if (result.ok) {
      setKeyState(result.data.keyState);
      if (result.data.keyRemoved) toast("The saved key was for another server, so it's removed. Enter the key for this one.");
      // A different server may offer different models.
      const server = `${value.provider} ${value.baseUrl}`;
      if (server !== savedServer.current) {
        savedServer.current = server;
        reloadModels();
      }
    }
    return result;
  });

  // Cards and the model select save at once, not after a pause.
  const [saveNow, setSaveNow] = useState(0);
  useEffect(() => {
    if (saveNow > 0) flush();
  }, [saveNow, flush]);

  const chooseProvider = (next: AiProvider) => {
    const nextOption = providerOption(next);
    setProvider(next);
    setBaseUrl(nextOption.defaultUrl);
    setModel(nextOption.defaultModel);
    setOtherModel(false);
    setUrlLeft(false);
    setKeyInput("");
    changed();
    setSaveNow((count) => count + 1);
  };

  const saveKey = async (change: { action: "set"; value: string } | { action: "clear" }) => {
    const result = toastResult(await track(saveApiKey({ provider, change })));
    if (!result.ok) return;
    setKeyState(result.data.keyState);
    setKeyInput("");
    changed();
    reloadModels();
  };

  // Public issue 118: empty goes back to the default; anything else is whole seconds within the limits.
  const saveTimeout = async () => {
    const typed = timeoutInput.trim();
    const seconds = typed === "" ? null : Number(typed);
    if (seconds !== null && !(Number.isInteger(seconds) && seconds >= AI_TIMEOUT_LIMITS.min && seconds <= AI_TIMEOUT_LIMITS.max)) {
      setTimeoutProblem(true);
      return;
    }
    setTimeoutProblem(false);
    if (seconds === savedTimeout.current) return;
    const result = toastResult(await track(saveAiTimeout({ seconds })));
    if (result.ok) savedTimeout.current = result.data.seconds;
  };

  const test = async () => {
    if (connection.status === "testing") return;
    if (keyInput.trim()) await saveKey({ action: "set", value: keyInput });
    // Actions run one after another, so pending saves land before the test.
    flush();
    setConnection({ status: "testing" });
    const result = await testAiConnection({});
    if (!result.ok) setConnection({ status: "failed", message: result.error });
    else if (result.data.connected) setConnection({ status: "connected", model: result.data.model, seconds: result.data.seconds });
    else setConnection({ status: "failed", message: result.data.message });
  };

  const models = [...new Set([...(modelList.loading ? [] : modelList.models), model].filter(Boolean))];

  return (
    <>
      <SettingsSectionIntro title="AI 服务">
        由它读取职位描述并撰写你的草稿。使用本地模型时，所有内容都留在你自己的机器上。
      </SettingsSectionIntro>

      <RadioGroup.Root
        aria-label="服务商"
        value={provider}
        onValueChange={(value) => chooseProvider(value as AiProvider)}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {PROVIDER_OPTIONS.map((entry) => (
          <RadioGroup.Item
            key={entry.value}
            value={entry.value}
            aria-label={entry.name}
            aria-describedby={`provider-${entry.value}`}
            className="group flex flex-col gap-1.5 rounded-card border border-line-card bg-card p-[18px] text-left hover:border-line-strong data-[state=checked]:border-primary data-[state=checked]:shadow-[0_0_0_1px_var(--color-primary)]"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-medium">{entry.name}</span>
              <span
                aria-hidden
                className="grid size-4 place-items-center rounded-full border-[1.5px] border-line-strong group-data-[state=checked]:border-primary"
              >
                <RadioGroup.Indicator className="size-2 rounded-full bg-primary" />
              </span>
            </span>
            <span id={`provider-${entry.value}`} className="flex flex-col gap-1.5">
              <span className="text-meta text-muted">{entry.description}</span>
              <span className="text-xs text-muted">{entry.tag}</span>
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>

      {!option.local && (
        <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
          {option.vendor
            ? `${option.vendor} 会收到每项任务所需的内容：${SENT_TO_HOSTED} 保留多久、在哪里处理，取决于你在 ${option.vendor} 的账户设置。`
            : `这台服务器会收到每项任务所需的内容：${SENT_TO_HOSTED} 如果它不在你自己的网络中，这些内容都会离开你的服务器，保留多久由运营方决定。`}
        </p>
      )}

      <Card className="grid grid-cols-1 gap-x-[18px] gap-y-5 sm:grid-cols-2">
        <Input
          className="sm:col-span-2"
          label="服务器地址"
          inputClassName="font-mono text-[13.5px]"
          value={baseUrl}
          placeholder={option.urlPlaceholder}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => {
            setBaseUrl(event.target.value);
            changed();
          }}
          onBlur={() => {
            setUrlLeft(true);
            flush();
          }}
          hint={
            urlLeft && baseUrl.trim() && !looksLikeUrl(baseUrl)
              ? "地址需以 http:// 或 https:// 开头。"
              : option.urlHint
          }
        />

        <div className="flex flex-col gap-2.5">
          <Select
            label="模型"
            value={otherModel ? OTHER_MODEL : model}
            onChange={(event) => {
              if (event.target.value === OTHER_MODEL) {
                setOtherModel(true);
                return;
              }
              setOtherModel(false);
              setModel(event.target.value);
              changed();
              setSaveNow((count) => count + 1);
            }}
            hint={!modelList.loading && modelList.problem ? `无法列出模型：${modelList.problem}` : undefined}
          >
            {!model && !otherModel && <option value="">{modelList.loading ? "正在加载模型…" : "选择模型"}</option>}
            {models.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value={OTHER_MODEL}>其他模型…</option>
          </Select>
          {otherModel && (
            <Input
              label="模型名称"
              value={model}
              placeholder="例如 llama3.1:8b"
              spellCheck={false}
              autoFocus
              onChange={(event) => {
                setModel(event.target.value);
                changed();
              }}
              onBlur={flush}
            />
          )}
        </div>

        {option.apiKey ? (
          <div className="flex flex-col gap-2.5">
            <Input
              label={option.apiKey.label}
              hint={keyState === "unreadable" ? undefined : option.apiKey.hint}
              type="password"
              autoComplete="off"
              value={keyInput}
              placeholder={
                keyState === "set"
                  ? "已保存 · 输入新密钥可替换"
                  : keyState === "env"
                    ? "正在使用 DOSSIER_AI_KEY · 输入可保存到此处"
                    : "加密保存在你的服务器上"
              }
              error={keyState === "unreadable" ? API_KEY_UNREADABLE : undefined}
              onChange={(event) => setKeyInput(event.target.value)}
              onBlur={() => {
                if (keyInput.trim()) void saveKey({ action: "set", value: keyInput });
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && keyInput.trim()) {
                  event.preventDefault();
                  void saveKey({ action: "set", value: keyInput });
                }
              }}
            />
            {(keyState === "set" || keyState === "unreadable") && (
              <Button variant="text" size="sm" className="self-start" onClick={() => void saveKey({ action: "clear" })}>
                删除已保存的密钥
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-[7px]">
            <span className="text-label text-muted">API 密钥</span>
            <p className="py-[11px] text-sm text-muted">本地模型不需要</p>
          </div>
        )}

        <Input
          label="Timeout, in seconds"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={timeoutInput}
          placeholder={String(fallbackTimeout)}
          error={timeoutProblem ? `A whole number of seconds, from ${AI_TIMEOUT_LIMITS.min} to ${AI_TIMEOUT_LIMITS.max.toLocaleString("en-US")}, or empty for ${fallbackTimeout}.` : undefined}
          hint={
            timeoutProblem
              ? undefined
              : initial.envTimeoutSeconds !== null
                ? `How long one request may take before Dossier gives up. Empty uses ${fallbackTimeout}, from DOSSIER_AI_TIMEOUT_SECONDS.`
                : `How long one request may take before Dossier gives up. Empty uses ${fallbackTimeout}, the default for ${option.local ? "a model on your own hardware" : "a hosted model"}.`
          }
          onChange={(event) => setTimeoutInput(event.target.value)}
          onBlur={() => void saveTimeout()}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void saveTimeout();
            }
          }}
        />

        <div className="flex flex-wrap items-center gap-3.5 pt-1 sm:col-span-2">
          <Button variant="secondary" onClick={() => void test()} disabled={connection.status === "testing"}>
            {connection.status === "testing" ? "正在测试…" : "测试连接"}
          </Button>
          <ConnectionStatus connection={connection} />
        </div>
      </Card>
    </>
  );
}

function ConnectionStatus({ connection }: { connection: Connection }) {
  const [dot, text, message] =
    connection.status === "connected"
      ? ["bg-success", "text-success", `已连接 · ${connection.model} 用时 ${connection.seconds.toLocaleString("zh-CN")} 秒`]
      : connection.status === "failed"
        ? ["bg-error", "text-error", connection.message]
        : connection.status === "testing"
          ? ["bg-status-offer", "text-muted", "正在发送一段简短的测试请求…"]
          : ["bg-faint", "text-muted", "上次修改后尚未测试"];
  return (
    <p role="status" className={cn("flex items-start gap-2 text-control", text)}>
      {/* One line high, so the dot stays by the first line when the message wraps. */}
      <span aria-hidden className="flex h-lh flex-none items-center">
        <span className={cn("size-2 rounded-full", dot)} />
      </span>
      {message}
    </p>
  );
}
