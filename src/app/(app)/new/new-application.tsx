"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { PageHeader } from "@/components/page-header";
import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Stepper } from "@/components/ui/stepper";
import { Textarea } from "@/components/ui/textarea";
import type { Tone } from "@/generated/prisma/enums";
import { useJob } from "@/hooks/use-job";
import type { DocumentsToWrite } from "@/lib/settings";
import { withSkillAdded, type Extracted } from "@/lib/application-data";
import type { PostingFit } from "@/lib/fit";
import { cancel, retry } from "@/lib/jobs/actions";
import { READ_POSTING_STEPS, WRITE_DOCUMENTS_STEPS } from "@/lib/jobs/application-steps";
import type { ReadPostingResult } from "@/lib/jobs/read-posting";
import type { WriteDocumentsResult } from "@/lib/jobs/write-documents";

import { openPendingTab, sendPendingTab } from "@/lib/claude-tab";

import { addSkill } from "../profile/actions";

import { createApplication, fetchPostingText, handOffToClaude, startReadingPosting, startScoringPosting, startWritingDocuments } from "./actions";
import { DetailsCard } from "./details-card";
import { createDraftStore } from "./draft-store";
import { MatchCard } from "./match-card";
import { ScoreCard } from "./score-card";
import { TailoringCard } from "./tailoring-card";
import { JobProgress, jobStep } from "./job-progress";

const STEPS = ["粘贴职位描述", "核对信息", "定制文档"] as const;

/** The editable details of "The application" (NEW-3). */
export type Details = {
  title: string;
  company: string;
  role: string;
  location: string;
  mode: string;
  salary: string;
  /** YYYY-MM-DD or empty. */
  deadline: string;
};

/** Everything the flow knows so far; nothing reaches the server as an application until the end. */
export type Draft = {
  step: "paste" | "reading" | "review" | "creating";
  posting: string;
  postingUrl: string;
  readJobId: string | null;
  /** The posting text that was read, so going back and on again doesn't read it twice. */
  readFor: string | null;
  read: ReadPostingResult | null;
  details: Details;
  tone: Tone;
  note: string;
  /** Which documents to write (#367); missing in drafts from before, which wrote both. */
  write?: DocumentsToWrite;
  writeJobId: string | null;
  /** The Find jobs posting it was started from (E14-8); missing in drafts from before. */
  postingId?: string | null;
  /** The startup it was started from with "Write to them" (#222). */
  startupId?: string | null;
  /** "Score it" (public issue 66): the job scoring the posting, and its score; missing in drafts from before. */
  scoreJobId?: string | null;
  score?: PostingFit | null;
};

/** A posting handed over by "Start application" on Find jobs (E14-8), or by "Write to them" on Startups (#222). */
export type FromPosting = {
  /** The Find jobs posting; null for a startup. */
  id: string | null;
  /** The startup and its name, from Startups. */
  startup?: { id: string; company: string };
  text: string;
  url: string;
  /** False when only the start of the posting came through. */
  complete: boolean;
};

export function detailsFrom(extracted: Extracted): Details {
  return {
    title: extracted.title ?? "",
    company: extracted.company ?? "",
    role: extracted.role ?? "",
    location: extracted.location ?? "",
    mode: extracted.mode ?? "",
    salary: extracted.salary ?? "",
    deadline: extracted.deadline ?? "",
  };
}

const EMPTY_DETAILS: Details = { title: "", company: "", role: "", location: "", mode: "", salary: "", deadline: "" };

// One draft per tab, in sessionStorage (E7-7); none while rendering on the server.
const draftStore = typeof window === "undefined" ? null : createDraftStore<Draft>();
const noStore = () => () => {};

const LEAVE_WARNING = "现在离开？我会停止处理这份申请，不会创建任何内容。";

/**
 * While `active`, leaving the page asks first (E7-7): the browser's own
 * prompt for closing or reloading, a confirm for links inside the app. A
 * confirmed in-app leave calls `onLeave`.
 */
function useLeaveGuard(active: boolean, onLeave: () => void) {
  const leave = useRef(onLeave);
  useLayoutEffect(() => {
    leave.current = onLeave;
  });
  useEffect(() => {
    if (!active) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const click = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.href === window.location.href) return;
      if (!window.confirm(LEAVE_WARNING)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      leave.current();
    };
    window.addEventListener("beforeunload", beforeUnload);
    // Capture, so it runs before Next.js' own link handling.
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
    };
  }, [active]);
}

export type NewApplicationProps = {
  /** Whether an AI provider is set up; without one, the page points to Settings. */
  aiReady: boolean;
  /** The Claude connector is on and Dossier has no usable AI model: a Claude chat writes it instead (#221). */
  writeInClaude?: boolean;
  /** Offered through "Use a sample posting" before the first application. */
  samplePosting: string | null;
  /** Settings → default cover letter tone (SET-6). */
  defaultTone: Tone;
  /** Settings → Documents to write (#367). */
  defaultWrite?: DocumentsToWrite;
  /** "+ New application": start over, whatever the tab kept. */
  fresh?: boolean;
  /** "Start application" on Find jobs: start over from this posting. */
  fromPosting?: FromPosting | null;
};

/** The new application flow (E7): paste → read → review → create. */
export function NewApplication({
  aiReady,
  writeInClaude = false,
  samplePosting,
  defaultTone,
  defaultWrite = "both",
  fresh = false,
  fromPosting = null,
}: NewApplicationProps) {
  const [initial] = useState<Draft>(() => ({
    step: "paste",
    posting: "",
    postingUrl: "",
    readJobId: null,
    readFor: null,
    read: null,
    details: EMPTY_DETAILS,
    tone: defaultTone,
    note: "",
    write: defaultWrite,
    writeJobId: null,
    postingId: null,
  }));
  // The server renders a fresh draft; the tab's own draft takes over once the page is live.
  const stored = useSyncExternalStore(draftStore?.subscribe ?? noStore, () => draftStore?.get() ?? null, () => null);
  const draft = stored ?? initial;
  // Set when a change here moves to another step; the tab's draft taking over on load doesn't count.
  const stepChanged = useRef(false);
  const setDraft = (next: (current: Draft) => Draft) => {
    const current = draftStore?.get() ?? initial;
    const updated = next(current);
    if (updated.step !== current.step) stepChanged.current = true;
    draftStore?.set(updated);
  };
  const update = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  const router = useRouter();
  useEffect(() => {
    if (!fresh) return;
    draftStore?.clear();
    router.replace("/new");
  }, [fresh, router]);
  // E14-8: a posting from Find jobs replaces the tab's draft, as "+ New
  // application" would, at the paste step, to check before reading it.
  useEffect(() => {
    if (!fromPosting) return;
    draftStore?.set({ ...initial, posting: fromPosting.text, postingUrl: fromPosting.url, postingId: fromPosting.id, startupId: fromPosting.startup?.id ?? null });
    toast(
      fromPosting.startup
        ? `这是“初创公司”了解到的 ${fromPosting.startup.company} 信息，不含联系方式。如果没写职位，请补上你要申请的职位，然后再读取。`
        : fromPosting.complete
          ? "这是来自“找工作”的职位描述。请检查后读取。"
          : "只获取到这份职位描述的开头。请从职位页面粘贴其余部分，然后读取。",
    );
    router.replace("/new");
  }, [fromPosting, initial, router]);
  const [starting, setStarting] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [readRevision, setReadRevision] = useState(0);

  // E11-3: a new step replaces the controls of the last one, so focus moves to
  // its heading (or the posting field) instead of getting lost.
  const stepArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!stepChanged.current) return;
    stepChanged.current = false;
    stepArea.current?.querySelector<HTMLElement>("h2[tabindex], textarea")?.focus();
  }, [draft.step]);

  // Reading ends on its own; move on to the review with what it found (E7-2).
  const readJob = useJob<ReadPostingResult>(draft.readJobId, readRevision, (job) => {
    if (job.status !== "DONE" || !job.result) return;
    const read = job.result;
    setDraft((current) =>
      current.step === "reading" && current.readJobId === job.id
        ? { ...current, step: "review", read, details: detailsFrom(read.extracted) }
        : current,
    );
  });

  const read = async () => {
    if (!draft.posting.trim()) {
      toast(samplePosting ? "请先粘贴职位描述，或试试示例。" : "请先粘贴职位描述。");
      return;
    }
    // Back and on again with the same posting: keep what was read and edited.
    if (draft.read && draft.readFor === draft.posting.trim()) {
      update({ step: "review" });
      return;
    }
    setStarting(true);
    const result = toastResult(await startReadingPosting({ posting: draft.posting }));
    setStarting(false);
    if (result.ok) update({ step: "reading", readJobId: result.data, readFor: draft.posting.trim(), read: null, scoreJobId: null, score: null });
  };

  // Public issue 66: the posting's score, with its reasons, before anything is written.
  const scoreJob = useJob<PostingFit>(draft.scoreJobId ?? null, 0, (job) => {
    if (job.status !== "DONE" && job.status !== "FAILED") return;
    if (job.status === "FAILED") toast(job.error ?? "无法为该职位评分。");
    update({ scoreJobId: null, ...(job.status === "DONE" && job.result ? { score: job.result } : {}) });
  });
  const scoring = Boolean(draft.scoreJobId) && (!scoreJob || scoreJob.status === "QUEUED" || scoreJob.status === "RUNNING");
  const scoreIt = async () => {
    if (scoring) return;
    const { title, company, location, mode, salary } = draft.details;
    const result = toastResult(await startScoringPosting({ posting: draft.posting, details: { title, company, location, mode, salary } }));
    if (result.ok) update({ scoreJobId: result.data });
  };

  // #221: Claude chat writes it on the user's own Claude plan, through the
  // connector, and saves it here as a Draft application.
  const writeWithClaude = async () => {
    if (!draft.posting.trim()) return toast("请先粘贴职位描述。");
    // Opened now, while the click still counts: a tab opened after waiting is blocked as a pop-up.
    const chat = openPendingTab();
    setStarting(true);
    const result = toastResult(await handOffToClaude({ posting: draft.posting, postingUrl: draft.postingUrl }));
    setStarting(false);
    if (!result.ok) return void chat?.close();
    sendPendingTab(chat, result.data.url);
    toast("正在 Claude 中撰写。Claude 保存后，它会以草稿形式出现在“申请”中。");
  };

  // E7-8: the posting's text from its link, to check before reading it.
  const fetchFromLink = async () => {
    if (!draft.postingUrl.trim()) return toast("请先填写职位链接。");
    setFetching(true);
    const result = toastResult(await fetchPostingText({ link: draft.postingUrl }));
    setFetching(false);
    if (!result.ok) return;
    const previous = draft.posting;
    update({ posting: result.data.text });
    const site = new URL(result.data.url).hostname.replace(/^www\./, "");
    toast(
      `已从 ${site} 获取职位描述。读取前请检查。`,
      previous.trim() ? { action: { label: "撤销", onClick: () => update({ posting: previous }) } } : {},
    );
  };

  // NEW-5: a missing skill goes into the profile, and the row becomes partly covered.
  const addToProfile = async (index: number, skill: string) => {
    const result = toastResult(await addSkill({ name: skill }));
    if (!result.ok) return;
    const name = result.data.skill.name;
    setDraft((current) => {
      if (!current.read) return current;
      const items = current.read.match.items.map((item, position) => (position === index ? withSkillAdded(item, name) : item));
      return { ...current, read: { ...current.read, match: { items } } };
    });
    toast(`已将“${name}”加入你的技能。在工作经历中把它关联到职位才会生效。`);
  };

  // E7-6: write the documents, then create the application from them.
  const [writeRevision, setWriteRevision] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saving = useRef(false);

  const save = async (writeJobId: string) => {
    if (saving.current) return;
    saving.current = true;
    setSaveError(null);
    const result = await createApplication({
      writeJobId,
      details: draft.details,
      postingUrl: draft.postingUrl,
      postingId: draft.postingId ?? null,
      startupId: draft.startupId ?? null,
    });
    saving.current = false;
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    toast("申请已就绪。在你确认之前不会发送任何内容。");
    draftStore?.clear();
    router.push(`/applications/${result.data}`);
  };

  const writeJob = useJob<WriteDocumentsResult>(draft.writeJobId, writeRevision, (job) => {
    if (job.status === "DONE" && job.id === draft.writeJobId) void save(job.id);
  });

  const create = async () => {
    if (!draft.read || !draft.readJobId || starting) return;
    setStarting(true);
    const result = toastResult(
      await startWritingDocuments({ readJobId: draft.readJobId, details: draft.details, match: draft.read.match, tone: draft.tone, note: draft.note, write: draft.write ?? "both" }),
    );
    setStarting(false);
    if (!result.ok) return;
    setSaveError(null);
    update({ step: "creating", writeJobId: result.data });
  };

  // Leaving while the AI works stops it; nothing gets created either way.
  const working =
    (draft.step === "reading" && readJob?.status !== "DONE" && readJob?.status !== "FAILED") ||
    (draft.step === "creating" && writeJob?.status !== "FAILED" && !saveError);
  useLeaveGuard(working, () => {
    const id = draft.step === "reading" ? draft.readJobId : draft.writeJobId;
    if (id) void cancel({ id });
  });

  const retryCreating = async () => {
    if (!draft.writeJobId) return;
    if (writeJob?.status === "DONE") return save(draft.writeJobId);
    if (toastResult(await retry({ id: draft.writeJobId })).ok) setWriteRevision((count) => count + 1);
  };

  const retryReading = async () => {
    if (!draft.readJobId) return;
    if (toastResult(await retry({ id: draft.readJobId })).ok) setReadRevision((count) => count + 1);
  };

  return (
    <>
      <PageHeader
        title="新建申请"
        description="粘贴一份职位描述。我会提取信息、对照你的档案匹配，并起草定制简历和求职信。"
      />
      <div className="flex max-w-[816px] flex-col gap-6 px-10 pb-20">
        <Stepper
          steps={STEPS}
          current={draft.step === "creating" ? 2 : draft.step === "review" ? 1 : 0}
          aria-label="新建申请步骤"
        />

        <div ref={stepArea} className="contents">
          {draft.step === "paste" && (
            <>
              {writeInClaude ? (
                <p role="note" className="rounded-card border border-line-card bg-card px-4 py-3 text-meta text-muted">
                  Dossier 没有自己的 AI 模型，因此由 Claude 来撰写：<strong className="text-ink">用 Claude 撰写</strong>会打开一个使用你的 Claude 套餐和 Dossier 连接器的 Claude 对话，并把简历和求职信保存到这里作为草稿。若要让 Dossier 自己撰写，{" "}
                  <Link href="/settings?section=ai" className="font-medium text-ink underline underline-offset-2">
                    请在 设置 → AI 服务 中选择模型
                  </Link>
                  。
                </p>
              ) : !aiReady && (
                <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
                  还没有设置 AI 服务，因此无法读取职位描述。{" "}
                  <Link href="/settings?section=ai" className="font-medium text-warning underline underline-offset-2">
                    在 设置 → AI 服务 中选择
                  </Link>
                </p>
              )}
              <Card className="flex flex-col gap-5">
                <Textarea
                  label="职位描述"
                  rows={14}
                  placeholder="把完整的职位描述粘贴到这里：职位、公司、要求等全部内容。"
                  value={draft.posting}
                  onChange={(event) => update({ posting: event.target.value })}
                />
                <div className="flex flex-col gap-2">
                  <div className="flex items-end gap-3">
                    <Input
                      className="flex-1"
                      label={
                        <>
                          职位链接 <span className="text-muted">（选填，随申请一起保存）</span>
                        </>
                      }
                      type="url"
                      inputMode="url"
                      placeholder="https://"
                      value={draft.postingUrl}
                      onChange={(event) => update({ postingUrl: event.target.value })}
                    />
                    <Button
                      variant="secondary"
                      className="mb-px"
                      aria-disabled={fetching || undefined}
                      onClick={() => void (fetching ? undefined : fetchFromLink())}
                    >
                      {fetching ? "正在获取…" : "获取"}
                    </Button>
                  </div>
                  <p className="text-meta text-muted">
                    “获取”会由你的服务器向招聘网站请求该页面，因此需要联网。读取前请检查获取到的内容。
                  </p>
                </div>
              </Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {samplePosting ? (
                  <Button variant="text" className="underline underline-offset-[3px]" onClick={() => update({ posting: samplePosting })}>
                    使用示例职位描述
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  aria-disabled={!draft.posting.trim() || starting || undefined}
                  onClick={() => void (starting ? undefined : writeInClaude ? writeWithClaude() : read())}
                >
                  {writeInClaude ? "用 Claude 撰写 →" : "读取职位描述 →"}
                </Button>
              </div>
            </>
          )}

          {draft.step === "reading" && (
            <JobProgress
              title="正在读取职位描述…"
              steps={READ_POSTING_STEPS}
              current={jobStep(READ_POSTING_STEPS, readJob)}
              error={readJob?.status === "FAILED" ? readJob.error : null}
              onRetry={() => void retryReading()}
              onBack={() => update({ step: "paste" })}
            />
          )}

          {draft.step === "review" && draft.read && (
            <>
              <DetailsCard details={draft.details} onChange={(details) => update({ details })} />
              <MatchCard match={draft.read.match} requirements={draft.read.extracted.requirements} onAddSkill={(index, skill) => void addToProfile(index, skill)} />
              <ScoreCard fit={draft.score ?? null} scoring={scoring} step={scoreJob?.step ?? null} onScore={() => void scoreIt()} />
              <TailoringCard
                write={draft.write ?? "both"}
                tone={draft.tone}
                note={draft.note}
                onWrite={(write) => update({ write })}
                onTone={(tone) => update({ tone })}
                onNote={(note) => update({ note })}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button variant="text" onClick={() => update({ step: "paste" })}>
                  ← 返回职位描述
                </Button>
                <Button aria-disabled={starting || undefined} onClick={() => void create()}>
                  创建申请 →
                </Button>
              </div>
            </>
          )}

          {draft.step === "creating" && (
            <JobProgress
              title="正在整理你的申请…"
              steps={WRITE_DOCUMENTS_STEPS}
              // "Saving the application" is the last step, once the documents are written.
              current={writeJob?.status === "DONE" ? 2 : jobStep(WRITE_DOCUMENTS_STEPS, writeJob)}
              error={writeJob?.status === "FAILED" ? writeJob.error : saveError}
              onRetry={() => void retryCreating()}
              onBack={() => update({ step: "review" })}
              backLabel="← 返回核对信息"
            />
          )}
        </div>
      </div>
    </>
  );
}
