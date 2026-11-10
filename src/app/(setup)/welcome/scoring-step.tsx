"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TYPESAFE_KEY_URL, type Scorer, type ScoringView } from "@/lib/scoring/scorers";
import { WIKI } from "@/lib/setup/instructions";

import { saveScorer, saveTypesafeKey, testJev } from "../../(app)/settings/actions";
import { ChoiceCards } from "./choice-cards";
import { InstructionList } from "./instruction-list";

type Status = { state: "idle" } | { state: "checking" } | { state: "connected" } | { state: "failed"; message: string };

const OPTIONS: readonly { value: Scorer; name: string; description: string; tag: string }[] = [
  {
    value: "AI",
    name: "你的 AI",
    description: "你选择的 AI 会为每个职位评分，并用自己的话说明匹配原因。无需额外设置。",
    tag: "推荐",
  },
  {
    value: "JEV",
    name: "TypeSafe 的 Jev",
    description: "一个擅长快速是/否判断的模型。Dossier 根据它的回答构建评分，理由引用职位原文。",
    tag: "需要 TypeSafe 密钥 · 早期访问",
  },
];

/**
 * The guide's scoring step (E21-4): Score in Find jobs and the job agent use
 * your AI unless you choose Jev, which comes with its key steps and a check.
 */
export function ScoringStep({ initial }: { initial: ScoringView }) {
  const router = useRouter();
  const [scorer, setScorer] = useState<Scorer>(initial.scorer);
  const [key, setKey] = useState("");
  const [status, setStatus] = useState<Status>({ state: "idle" });

  const choose = async (next: Scorer) => {
    setScorer(next);
    setStatus({ state: "idle" });
    if (toastResult(await saveScorer({ scorer: next })).ok) router.refresh();
  };

  const check = async () => {
    setStatus({ state: "checking" });
    if (key.trim() && !toastResult(await saveTypesafeKey({ change: { action: "set", value: key } })).ok) return setStatus({ state: "idle" });
    const result = toastResult(await testJev({}));
    if (!result.ok) return setStatus({ state: "idle" });
    if (!result.data.connected) return setStatus({ state: "failed", message: result.data.message });
    setKey("");
    setStatus({ state: "connected" });
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-8">
      <ChoiceCards label="评分方式" options={OPTIONS} value={scorer} onChange={(next) => void choose(next)} />
      {scorer === "JEV" && (
        <Card className="flex flex-col gap-6">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[140px_1fr]">
            <dt className="font-medium">费用</dt>
            <dd className="text-pretty text-muted">你为 TypeSafe 读取的每个职位付费。它处于早期访问阶段，新账户可能需要等待密钥。</dd>
            <dt className="font-medium">你的数据</dt>
            <dd className="text-pretty text-muted">
              你评分的每个职位会连同档案一起发送到 TypeSafe，但不包含姓名、联系方式或推荐人。TypeSafe 不会用它训练。Jev 最擅长英文。
            </dd>
          </dl>
          <InstructionList
            label="设置 Jev"
            steps={[
              { text: "注册 TypeSafe，然后打开控制台的密钥页面并创建一个密钥。", link: { href: TYPESAFE_KEY_URL, label: "TypeSafe 控制台" } },
              { text: "复制密钥并粘贴到下方。" },
            ]}
          />
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (status.state !== "checking") void check();
            }}
          >
            <Input
              label="TypeSafe 密钥"
              type="password"
              autoComplete="off"
              placeholder={initial.keyState === "set" ? "已保存 · 粘贴新的可替换" : "粘贴到这里"}
              hint="加密保存在你的服务器上，之后不会再显示。"
              value={key}
              onChange={(event) => setKey(event.target.value)}
            />
            <Button type="submit" className="self-start" aria-disabled={status.state === "checking" || undefined}>
              {status.state === "checking" ? "正在检查…" : "检查"}
            </Button>
          </form>
          <div role="status" className="text-sm empty:hidden">
            {status.state === "connected" && <p className="text-success">可用：Jev 已响应。</p>}
            {status.state === "failed" && <p className="rounded-card bg-warning-surface px-4 py-3 font-medium text-warning">{status.message}</p>}
          </div>
          <a href={`${WIKI}/Choosing-an-AI-provider#scoring-with-jev`} target="_blank" rel="noopener noreferrer" className="self-start text-meta text-muted underline underline-offset-2 hover:text-ink">
            wiki 上的更多帮助 <span className="sr-only">（在新标签页打开）</span>
          </a>
        </Card>
      )}
    </div>
  );
}
