"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { PageHeader } from "@/components/page-header";
import { ScoreBadge } from "@/components/score-badge";
import { linksAttribution, SourceAttribution } from "@/components/source-attribution";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useJob } from "@/hooks/use-job";
import type { AgentCandidateView, AgentView } from "@/lib/agent/view";
import { AGENT_MAX_SOURCE_REQUESTS_PER_DAY } from "@/lib/agent/limits";

import { approveAgentDraft, dismissAgentCandidate, prepareAgentDraft, restoreAgentCandidate, runAgentNow } from "./actions";

type ScanResult = { message: string };
type DraftResult = { applicationId: string };

const SETTINGS: Record<NonNullable<AgentView["setupSection"]>, { href: string; label: string }> = {
  agent: { href: "/settings?section=agent", label: "设置 → 求职助手" },
  ai: { href: "/settings?section=ai", label: "设置 → AI 服务" },
  jobs: { href: "/settings?section=jobs", label: "设置 → 职位搜索" },
  scoring: { href: "/settings?section=scoring", label: "设置 → 评分" },
};

/**
 * The Agent screen (E16-6): what the job agent searches, when it runs, the
 * drafts it prepared and the postings it scored, waiting for a look. Nothing
 * here sends anything.
 */
export function AgentScreen({ view }: { view: AgentView }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [runJobId, setRunJobId] = useState(view.runJobId);
  const [showBelow, setShowBelow] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<AgentCandidateView | null>(null);

  const run = useJob<ScanResult>(runJobId, 0, (job) => {
    if (job.status !== "DONE" && job.status !== "FAILED") return;
    setRunJobId(null);
    toast(job.status === "DONE" ? (job.result?.message ?? "本次运行已完成。") : (job.error ?? "本次运行未完成。"));
    router.refresh();
  });
  const running = Boolean(runJobId) && (!run || run.status === "QUEUED" || run.status === "RUNNING");

  const runNow = () =>
    startTransition(async () => {
      const result = toastResult(await runAgentNow({}));
      if (result.ok) setRunJobId(result.data.jobId);
    });

  const hide = (id: string, gone: boolean) =>
    setHidden((current) => {
      const next = new Set(current);
      if (gone) next.add(id);
      else next.delete(id);
      return next;
    });

  const dismiss = (candidate: AgentCandidateView) =>
    startTransition(async () => {
      hide(candidate.id, true);
      const result = await dismissAgentCandidate({ candidateId: candidate.id });
      if (!result.ok) {
        hide(candidate.id, false);
        return toast(result.error);
      }
      const undo = result.data.undo;
      if (!undo) return toast("已忽略，连同其草稿。不会再出现。");
      toast("已忽略。不会再出现。", {
        action: {
          label: "撤销",
          onClick: () =>
            void restoreAgentCandidate({ ...undo, reasons: stringList(undo.reasons), redFlags: stringList(undo.redFlags) }).then((restored) => {
              if (!toastResult(restored).ok) return;
              hide(candidate.id, false);
              router.refresh();
            }),
        },
      });
      router.refresh();
    });

  const drafts = view.drafts.filter((candidate) => !hidden.has(candidate.id));
  const scored = view.scored.filter((candidate) => !hidden.has(candidate.id));
  const below = view.belowMinimum.filter((candidate) => !hidden.has(candidate.id));
  const empty = drafts.length === 0 && scored.length === 0;

  return (
    <>
      <PageHeader
        title="求职助手"
        description="每天一次，它会搜索新职位，对照你的档案评分，并把最合适的保留在这里。草稿会等你审核，任何内容都不会被发送。"
        actions={
          <Button aria-disabled={running || pending || undefined} onClick={() => !running && !pending && runNow()}>
            {running ? "正在运行…" : "立即全部运行"}
          </Button>
        }
      />
      <div className="flex flex-col gap-8 px-4 pb-20 sm:px-10">
        <Notices view={view} />

        <Card padding="none" className="px-7 py-2">
          <dl>
            <Fact label="助手状态">{view.enabled ? "已启用" : "已关闭"}</Fact>
            <Fact label="已启用搜索">{view.searches.filter((search) => search.enabled).length} / {view.searches.length}</Fact>
            <Fact label="上次运行">
              {view.lastRun ? (
                <>
                  {view.lastRun.at}
                  {view.lastRun.message && <span className="block text-muted">{view.lastRun.message}</span>}
                </>
              ) : (
                "尚未运行"
              )}
            </Fact>
            <Fact label="下次运行">{view.nextRun ?? "已关闭"}</Fact>
            <Fact label="可用来源请求">{Math.max(0, AGENT_MAX_SOURCE_REQUESTS_PER_DAY - view.sourceRequestsUsed)} / {AGENT_MAX_SOURCE_REQUESTS_PER_DAY}（滚动 24 小时预算）</Fact>
            <Fact label="整批配额可用时间">{view.nextEligibility}（{view.timeZone}）</Fact>
          </dl>
          {running && (
            <p role="status" className="border-t border-line py-3.5 text-sm text-muted">
              {run?.step ?? "正在启动运行…"}
            </p>
          )}
        </Card>

        <Card padding="none" className="flex flex-col gap-4 px-7 py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-section">循环搜索</h2>
            <Link href="/settings?section=agent" className="text-meta text-muted underline underline-offset-2">管理搜索与共享计划</Link>
          </div>
          {view.searches.length === 0 ? <p className="text-meta text-muted">还没有保存的搜索。</p> : <ol className="flex flex-col gap-3">
            {view.searches.map((search) => {
              const last = view.searchHistory.find((result) => result.searchId === search.id);
              return <li key={search.id} className="border-t border-line pt-3 text-sm">
                <p className="break-words font-medium">{search.name} · {search.enabled ? "已启用" : "已停用"}</p>
                <p className="text-meta text-muted break-words">{search.query.keywords}{search.query.place ? ` · ${search.query.place}` : ""} · {search.query.country.toUpperCase() || "未选择国家"}</p>
                <p className="text-meta text-muted">{last ? `${last.error ? "上次来源请求失败" : "上次来源请求完成"}：${last.at} · 找到 ${last.found} 个 · ${last.fresh} 个新职位` : "尚未运行（无保留结果）。"}</p>
                {last && <p className="text-xs text-muted">{last.batchMessage ? `批次结果：${last.batchMessage}` : "批次待处理或仍在处理中；发现数量可能不完整。"}</p>}
                {last?.searchName !== undefined && last.searchName !== search.name && <p className="text-xs text-muted">以“{last.searchName}”运行</p>}
                {last?.error && <p className="text-meta text-error">{last.error}</p>}
              </li>;
            })}
          </ol>}
          {view.searchResults.length > 0 && <div className="border-t border-line pt-3">
            <h3 className="text-field font-medium">上批发现结果</h3>
            <ul className="mt-2 flex flex-col gap-2 text-meta text-muted">{view.searchResults.map((result) => <li key={result.searchId} className="break-words">
              {result.searchName}{!view.searches.some((search) => search.id === result.searchId) ? "（已删除的搜索）" : ""}：找到 {result.found} 个 · {result.fresh} 个新职位{result.error ? ` · 来源请求失败：${result.error}` : " · 来源请求完成"}
            </li>)}</ul>
          </div>}
          <p className="text-meta text-muted">各搜索的“找到”数量可能重叠，请不要把它们相加当作不重复的职位数。“新职位”在每次搜索时统计，之后才会对共享批次去重并评分。候选职位会保留发现时使用的搜索名称，即使该搜索已重命名或删除。</p>
          <p className="text-meta text-muted">每个已启用的搜索依次发出一个首页来源请求。共享限额为滚动 24 小时内 {AGENT_MAX_SOURCE_REQUESTS_PER_DAY} 次请求，失败尝试也计入。整批都放得下时才会运行全部；手动运行还需距上次运行至少一小时。每次运行在所有搜索间共享 {view.maxScores} 个 AI 评分{view.autoDraft ? ` 和 ${view.maxDrafts} 份自动草稿` : "；自动草稿已关闭"}。</p>
        </Card>

        <Section title="待审核草稿" count={drafts.length}>
          {drafts.length === 0 ? (
            <Empty>
              {view.autoDraft
                ? "还没有草稿。运行后，最合适的新职位会在这里生成草稿。"
                : "还没有草稿。可以从已评分的职位准备一份，或在 设置 → 求职助手 中让助手自动准备。"}
            </Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {drafts.map((candidate) => (
                <li key={candidate.id}>
                  <CandidateCard candidate={candidate}>
                    <Link href={`/applications/${candidate.applicationId}`} className={buttonClassName("primary", "sm", "hover:text-on-primary")}>
                      审核草稿
                    </Link>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        startTransition(async () => {
                          if (toastResult(await approveAgentDraft({ candidateId: candidate.id })).ok) router.refresh();
                        })
                      }
                    >
                      批准
                    </Button>
                    <OpenPosting url={candidate.url} />
                    <Button variant="danger-text" size="sm" className="ml-auto" onClick={() => setConfirming(candidate)}>
                      忽略
                    </Button>
                  </CandidateCard>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="已评分职位" count={scored.length}>
          {scored.length === 0 ? (
            <Empty>{empty ? "还没有等待中的职位。运行后，最适合你的职位会出现在这里。" : "没有等待草稿的职位。"}</Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {scored.map((candidate) => (
                <li key={candidate.id}>
                  <ScoredCard candidate={candidate} onDismiss={() => dismiss(candidate)} />
                </li>
              ))}
            </ul>
          )}
          {below.length > 0 && (
            <div className="flex flex-col gap-3">
              <button type="button" aria-expanded={showBelow} onClick={() => setShowBelow(!showBelow)} className="w-fit text-meta text-muted underline underline-offset-2 hover:text-ink">
                {below.length} 个低于最低分 {view.minScore} · {showBelow ? "隐藏" : "显示"}
              </button>
              {showBelow && (
                <ul className="flex flex-col gap-3">
                  {below.map((candidate) => (
                    <li key={candidate.id}>
                      <ScoredCard candidate={candidate} onDismiss={() => dismiss(candidate)} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Section>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title="忽略这份草稿？"
        description="它的简历、求职信和对话都会被删除，该职位也不会再出现。"
        confirmLabel="忽略草稿"
        onConfirm={() => {
          if (confirming) dismiss(confirming);
          setConfirming(null);
        }}
      />
    </>
  );
}

const stringList = (value: unknown): string[] | null => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : null);

/** Why the agent isn't running, and where to fix it. */
function Notices({ view }: { view: AgentView }) {
  const note = (children: ReactNode) => (
    <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
      {children}
    </p>
  );
  if (!view.enabled) {
    return note(
      <>
        求职助手已关闭。
        <Link href={SETTINGS.agent.href} className="font-medium text-warning underline underline-offset-2">
          在 设置 → 求职助手 中开启
        </Link>
        {view.drafts.length + view.scored.length > 0 && "。之前找到的内容仍在这里。"}
      </>,
    );
  }
  if (view.setupProblem && view.setupSection) {
    return note(
      <>
        {view.setupProblem.replace(/ in Settings → [^.]+ first\.$/, ".")}{" "}
        <Link href={SETTINGS[view.setupSection].href} className="font-medium text-warning underline underline-offset-2">
          前往 {SETTINGS[view.setupSection].label}
        </Link>
      </>,
    );
  }
  if (view.limitReached) return note(`整批所需的来源请求超过可用数量。配额下次可用时间：${view.nextEligibility}（${view.timeZone}）。`);
  return null;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-line py-3.5 text-sm first:border-t-0 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="sm:text-right">{children}</dd>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const id = `agent-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="font-serif text-section">
          {title}
        </h2>
        <p className="text-meta text-muted">{count} 个等待中</p>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-card border border-line-card bg-card px-5 py-4 text-sm text-muted">{children}</p>;
}

function OpenPosting({ url }: { url: string }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClassName("secondary", "sm")}>
      打开职位 <span className="sr-only">（在新标签页打开）</span>
    </a>
  );
}

/** A posting the agent found: what it is, its score and why. The actions go below. */
function CandidateCard({ candidate, children }: { candidate: AgentCandidateView; children: ReactNode }) {
  return (
    <Card padding="none" className="flex flex-col gap-3.5 px-6 py-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-serif text-[20px] leading-tight text-pretty">{candidate.title}</h3>
          {candidate.company && <p className="text-sm text-ink">{candidate.company}</p>}
          {candidate.facts && <p className="text-meta text-muted">{candidate.facts}</p>}
          {candidate.origin && <p className="text-xs text-muted">{candidate.origin}</p>}
          {candidate.searches.length > 0 && <p className="text-xs text-muted break-words">发现于：{candidate.searches.map((search) => `${search.searchName}${search.searchId === null ? "（已删除的搜索）" : ""}`).join(" · ")}</p>}
          {/* As the source's terms ask (E14-2); the origin names the others. */}
          {linksAttribution(candidate.source) && <SourceAttribution source={candidate.source} url={candidate.url} className="mt-1.5 self-start" />}
        </div>
        <ScoreBadge score={candidate.score} />
      </div>
      {candidate.reasons.length > 0 && (
        <ul aria-label="适合的原因" className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
          {candidate.reasons.map((reason, index) => (
            <li key={index}>{reason}</li>
          ))}
        </ul>
      )}
      {candidate.redFlags.length > 0 && (
        <div className="rounded-card bg-warning-surface px-3.5 py-2.5 text-meta text-warning">
          <p className="font-medium">值得注意</p>
          <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4">
            {candidate.redFlags.map((flag, index) => (
              <li key={index}>{flag}</li>
            ))}
          </ul>
        </div>
      )}
      {candidate.error && (
        <p role="alert" className="text-meta text-error">
          {candidate.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-3.5">{children}</div>
    </Card>
  );
}

/** A scored posting: Prepare draft (following the job while it writes), Open posting, Dismiss. */
function ScoredCard({ candidate, onDismiss }: { candidate: AgentCandidateView; onDismiss: () => void }) {
  const router = useRouter();
  const [jobId, setJobId] = useState(candidate.draftJobId);
  const [starting, startTransition] = useTransition();
  const job = useJob<DraftResult>(jobId, 0, (update) => {
    if (update.status === "DONE") {
      setJobId(null);
      toast("草稿已准备好，等待你审核。");
      router.refresh();
    } else if (update.status === "FAILED") {
      setJobId(null);
      toast(update.error ?? "无法准备草稿。");
      router.refresh();
    }
  });
  const preparing = starting || Boolean(jobId);

  const prepare = () =>
    startTransition(async () => {
      const result = toastResult(await prepareAgentDraft({ candidateId: candidate.id }));
      if (!result.ok) return;
      if (result.data.applicationId) router.refresh();
      else setJobId(result.data.jobId);
    });

  return (
    <CandidateCard candidate={candidate}>
      <Button size="sm" aria-disabled={preparing || undefined} onClick={() => !preparing && prepare()}>
        {preparing ? "正在准备草稿…" : "准备草稿"}
      </Button>
      <OpenPosting url={candidate.url} />
      {preparing && job?.step && (
        <span role="status" className="text-meta text-muted">
          {job.step}
        </span>
      )}
      <Button variant="danger-text" size="sm" className="ml-auto" onClick={onDismiss}>
        忽略
      </Button>
    </CandidateCard>
  );
}
