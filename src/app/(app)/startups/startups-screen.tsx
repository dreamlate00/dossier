"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { PageHeader } from "@/components/page-header";
import { ScoreBadge } from "@/components/score-badge";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useJob } from "@/hooks/use-job";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/dates";
import { postedAgo } from "@/lib/job-search/search";
import {
  STARTUP_SOURCE_INFO,
  STARTUP_SOURCES,
  startupFilterHref,
  type StartupEmail,
  type StartupFilter,
  type StartupsRefresh,
  type StartupStatusName,
  type StartupView,
} from "@/lib/startups/types";

import { lookUpStartupAddresses, refreshStartupsNow, removeStartupForGood, saveStartupNotes, setStartupStatus } from "./actions";

export type StartupsScreenProps = {
  filter: StartupFilter;
  list: { startups: StartupView[]; total: number; counts: Record<StartupStatusName, number> };
  lastRefresh: StartupsRefresh | null;
  refreshJobId: string | null;
  /** The profile's city and country, for the place filter; "" when not set. */
  city: string;
  country: string;
  /** The profile's headline, for the subject of an email from the user's own mail. */
  headline: string;
  /** Whether an AI provider is set up, so "Write to them" can start an application. */
  aiReady: boolean;
  today: string;
};

const VIEWS: { status: StartupStatusName; label: string }[] = [
  { status: "NEW", label: "待查看" },
  { status: "SAVED", label: "已收藏" },
  { status: "CONTACTED", label: "已联系" },
  { status: "DISMISSED", label: "已忽略" },
];

const EMAIL_LABEL_NAMES: Record<StartupEmail["label"], string> = { Hiring: "招聘", Founders: "创始人", General: "通用", Person: "个人" };

/**
 * The Startups screen (#222): startups that are hiring, from YC startups' job
 * posts and Hacker News' "Who is hiring?", ranked against the profile, with
 * the addresses they publish for applications. Dossier sends nothing: the
 * user writes to each one, from New application or their own mail.
 */
export function StartupsScreen({ filter, list, lastRefresh, refreshJobId, city, country, headline, aiReady, today }: StartupsScreenProps) {
  const router = useRouter();
  const [jobId, setJobId] = useState(refreshJobId);
  const [starting, startTransition] = useTransition();

  const job = useJob<StartupsRefresh>(jobId, 0, (update) => {
    if (update.status !== "DONE" && update.status !== "FAILED") return;
    setJobId(null);
    if (update.status === "FAILED") return toast(update.error ?? "刷新未完成，请重试。");
    const added = update.result?.added ?? 0;
    toast(added > 0 ? `发现 ${added} 家新初创公司。` : "这次没有新的初创公司。");
    router.refresh();
  });
  const refreshing = Boolean(jobId) && (!job || job.status === "QUEUED" || job.status === "RUNNING");

  const refresh = () =>
    startTransition(async () => {
      const result = toastResult(await refreshStartupsNow({}));
      if (result.ok) setJobId(result.data.jobId);
    });

  const go = (change: Partial<StartupFilter>) => router.replace(startupFilterHref({ ...filter, ...change }), { scroll: false });

  return (
    <>
      <PageHeader
        title="初创公司"
        description="正在招聘的初创公司，来自 YC 初创公司的招聘帖和 Hacker News 的“Who is hiring?”，按你的档案排名，并附上每家公布的申请邮箱。由你亲自写信联系。"
        actions={
          <Button aria-disabled={refreshing || starting || undefined} onClick={() => !refreshing && !starting && refresh()}>
            {refreshing ? "正在刷新…" : "刷新"}
          </Button>
        }
      />
      <div className="flex flex-col gap-6 px-10 pb-20">
        <RefreshStatus lastRefresh={lastRefresh} refreshing={refreshing} step={job?.step ?? null} today={today} />
        {lastRefresh && (
          <>
            <ViewTabs filter={filter} counts={list.counts} />
            <Filters filter={filter} city={city} country={country} onChange={go} />
            {list.startups.length === 0 ? (
              <Empty filter={filter} />
            ) : (
              <>
                <p className="text-meta text-muted">
                  {list.total > list.startups.length ? `共 ${list.total} 家中的前 ${list.startups.length} 家` : `${list.total} 家初创公司`}
                  {filter.sort === "match" ? "，最匹配的在前。" : "，最新的在前。"}
                </p>
                <ul className="flex flex-col gap-3">
                  {list.startups.map((startup) => (
                    <li key={`${startup.id}:${startup.status}:${startup.emails.length}:${startup.score}`}>
                      <StartupCard startup={startup} headline={headline} aiReady={aiReady} today={today} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}

function RefreshStatus({ lastRefresh, refreshing, step, today }: { lastRefresh: StartupsRefresh | null; refreshing: boolean; step: string | null; today: string }) {
  if (refreshing) {
    return (
      <p role="status" className="rounded-card border border-line-card bg-card px-4 py-3 text-meta text-muted">
        {step ?? "正在开始…"} 大约需要一两分钟。
      </p>
    );
  }
  if (!lastRefresh) {
    return (
      <div role="note" className="flex flex-col gap-2 rounded-panel border border-line-card bg-card px-6 py-5 text-sm text-pretty">
        <p>
          点击 <strong>刷新</strong> 查找初创公司。Dossier 会读取 YC 初创公司的招聘帖和 Hacker News 本月的“Who is hiring?”帖子，保留在你所在地区或远程招聘的公司，并前往最匹配公司的网站，按照其 robots.txt 查找公布的申请邮箱。
        </p>
        <p className="text-muted">
          之后在你使用此页面时，每天刷新一次。不会向任何人发送内容：由你决定给谁写信。
        </p>
      </div>
    );
  }
  const failed = lastRefresh.sources.filter((source) => source.error);
  return (
    <div className="flex flex-col gap-2 text-meta text-muted">
      <p>
        上次刷新于 {formatDateTime(new Date(lastRefresh.at), undefined, new Date(today))}：{" "}
        {lastRefresh.sources
          .filter((source) => !source.error)
          .map((source) => `${STARTUP_SOURCE_INFO[source.source].name} ${source.found}`)
          .join(" · ")}
        .
      </p>
      {failed.length > 0 && (
        <p role="note" className="rounded-card bg-warning-surface px-4 py-2.5 text-warning">
          {failed.map((source) => source.error).join("；")}。{failed.length < lastRefresh.sources.length ? "另一个来源正常。" : ""}下次刷新会重试。
        </p>
      )}
    </div>
  );
}

function ViewTabs({ filter, counts }: { filter: StartupFilter; counts: Record<StartupStatusName, number> }) {
  return (
    <nav aria-label="初创公司视图" className="flex flex-wrap gap-1.5">
      {VIEWS.map((view) => (
        <Link
          key={view.status}
          href={startupFilterHref({ ...filter, status: view.status })}
          aria-current={view.status === filter.status ? "page" : undefined}
          className={cn(
            "flex items-baseline gap-1.5 rounded-control border px-3 py-2 text-control",
            view.status === filter.status
              ? "border-primary bg-selected font-medium text-primary-text hover:text-primary-text"
              : "border-line-field bg-card text-ink hover:border-line-strong hover:bg-hover hover:text-ink",
          )}
        >
          {view.label}
          <span className="text-xs opacity-65">{counts[view.status]}</span>
        </Link>
      ))}
    </nav>
  );
}

function Filters({ filter, city, country, onChange }: { filter: StartupFilter; city: string; country: string; onChange: (change: Partial<StartupFilter>) => void }) {
  const [q, setQ] = useState(filter.q);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onChange({ q: q.trim() });
  };
  return (
    <form
      role="search"
      aria-label="筛选初创公司"
      onSubmit={submit}
      className="grid grid-cols-1 items-end gap-4 rounded-panel border border-line-card bg-card p-6 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]"
    >
      <Input label="搜索" value={q} placeholder="例如：android、fintech、Berlin" onChange={(event) => setQ(event.target.value)} onBlur={() => q.trim() !== filter.q && onChange({ q: q.trim() })} />
      <Select label="地点" value={filter.place} onChange={(event) => onChange({ place: event.target.value as StartupFilter["place"] })}>
        <option value="any">不限</option>
        {city && <option value="city">{city}</option>}
        {country && <option value="country">{country}</option>}
        <option value="remote">远程{country ? `，接受${country}` : ""}</option>
      </Select>
      <Select label="来源" value={filter.source} onChange={(event) => onChange({ source: event.target.value as StartupFilter["source"] })}>
        <option value="">两个来源</option>
        {STARTUP_SOURCES.map((source) => (
          <option key={source} value={source}>
            {STARTUP_SOURCE_INFO[source].name}
          </option>
        ))}
      </Select>
      <Select label="匹配" value={String(filter.minScore)} onChange={(event) => onChange({ minScore: Number(event.target.value) })}>
        <option value="0">不限</option>
        <option value="50">50 分及以上</option>
        <option value="70">70 分及以上</option>
        <option value="85">85 分及以上</option>
      </Select>
      <Select label="排序" value={filter.sort} onChange={(event) => onChange({ sort: event.target.value as StartupFilter["sort"] })}>
        <option value="match">最匹配</option>
        <option value="newest">最新</option>
      </Select>
      <div className="sm:col-span-2 lg:col-span-5">
        <Checkbox label="只看有联系邮箱的" checked={filter.withEmail} onChange={(event) => onChange({ withEmail: event.target.checked })} />
      </div>
    </form>
  );
}

function Empty({ filter }: { filter: StartupFilter }) {
  const filtered = filter.q || filter.place !== "any" || filter.source || filter.minScore > 0 || filter.withEmail;
  return (
    <p className="rounded-panel border border-dashed border-line-strong px-7 py-10 text-center text-sm text-muted">
      {filtered ? "没有符合这些筛选条件的公司，试试放宽条件。" : filter.status === "NEW" ? "没有新的可查看内容。下次刷新可能会带来更多。" : "这里还没有内容。"}
    </p>
  );
}

/** A subject for writing from the user's own mail. */
const mailto = (email: string, company: string, headline: string) =>
  `mailto:${email}?subject=${encodeURIComponent(headline ? `${headline}，有意加入${company}` : `有意加入${company}`)}`;

function StartupCard({ startup: initial, headline, aiReady, today }: { startup: StartupView; headline: string; aiReady: boolean; today: string }) {
  const router = useRouter();
  const [startup, setStartup] = useState(initial);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const info = STARTUP_SOURCE_INFO[startup.source];
  const posted = postedAgo(startup.postedAt, new Date(today));
  const blocked = Boolean(startup.noApplicationsFrom);

  const move = async (status: StartupStatusName, message: string) => {
    if (busy) return;
    setBusy(status);
    const before = startup.status;
    const result = toastResult(await setStartupStatus({ id: startup.id, status }));
    setBusy(null);
    if (!result.ok) return;
    toast(message, {
      action: {
        label: "撤销",
        onClick: () => void setStartupStatus({ id: startup.id, status: before }).then((undone) => toastResult(undone).ok && router.refresh()),
      },
    });
    router.refresh();
  };

  const lookUp = async (people: boolean) => {
    if (busy) return;
    setBusy(people ? "people" : "emails");
    const result = toastResult(await lookUpStartupAddresses({ id: startup.id, people }));
    setBusy(null);
    if (!result.ok) return;
    const added = result.data.emails.length - startup.emails.length;
    setStartup(result.data);
    if (result.data.noApplicationsFrom) toast("他们的网站表示不接受主动投递。");
    else if (added > 0) toast(`在其网站上找到 ${added} 个邮箱。`);
    else toast(people ? "他们的网站没有公布任何个人邮箱。" : "他们的网站没有公布申请邮箱。试试招聘页面。");
  };

  const remove = async () => {
    setRemoving(false);
    if (toastResult(await removeStartupForGood({ id: startup.id })).ok) router.refresh();
  };

  return (
    <article aria-label={startup.company} className="flex flex-col gap-4 rounded-panel border border-line-card bg-card px-6 py-5">
      <div className="flex items-start gap-4">
        <ScoreBadge score={startup.score} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-serif text-section">{startup.company}</h3>
            <span className="rounded-full border border-line-field px-2 py-0.5 text-xs text-muted">
              {info.name} · {info.kind}
            </span>
          </div>
          <p className="text-sm text-pretty">{startup.summary}</p>
          <p className="text-meta text-muted">{[startup.location, startup.remote && !/remote/i.test(startup.location) ? "远程" : "", startup.stage, posted].filter(Boolean).join(" · ")}</p>
        </div>
      </div>

      {startup.roles.length > 0 && (
        <ul aria-label="职位" className="flex flex-wrap gap-1.5">
          {startup.roles.map((role) => (
            <li key={role} className="rounded-full border border-line-field bg-input px-2.5 py-1 text-xs">
              {role}
            </li>
          ))}
        </ul>
      )}

      {startup.reasons.length > 0 && <p className="text-meta text-muted">{startup.reasons.join(" · ")}</p>}

      {blocked && (
        <p role="note" className="rounded-card bg-warning-surface px-4 py-2.5 text-meta text-warning">
          他们的网站表示不接受主动投递：{startup.noApplicationsFrom}。请通过已发布的职位申请。
        </p>
      )}

      <Emails emails={startup.emails} company={startup.company} headline={headline} peopleChecked={Boolean(startup.peopleCheckedAt)} />

      <div className="flex flex-wrap items-center gap-2">
        {startup.applicationId ? (
          <Link href={`/applications/${startup.applicationId}`} className={buttonClassName("secondary", "sm")}>
            打开申请
          </Link>
        ) : !blocked && aiReady ? (
          <Link href={`/new?startup=${encodeURIComponent(startup.id)}`} className={buttonClassName("primary", "sm")}>
            写信给他们
          </Link>
        ) : !blocked ? (
          <Link href="/settings?section=ai" className="text-meta text-muted underline underline-offset-2 hover:text-ink">
            选择 AI 服务以撰写申请
          </Link>
        ) : null}
        {startup.website && !blocked && (
          <Button size="sm" variant="secondary" aria-disabled={busy !== null || undefined} onClick={() => void lookUp(false)}>
            {busy === "emails" ? "正在查找…" : startup.emailsCheckedAt ? "再次在其网站查找" : "在其网站查找邮箱"}
          </Button>
        )}
        {startup.website && !blocked && startup.emailsCheckedAt && (
          <Button size="sm" variant="text" aria-disabled={busy !== null || undefined} onClick={() => void lookUp(true)}>
            {busy === "people" ? "正在查找…" : "查找个人邮箱"}
          </Button>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-3">
          {startup.status !== "SAVED" && startup.status !== "CONTACTED" && startup.status !== "DISMISSED" && (
            <Button size="sm" variant="secondary" aria-disabled={busy !== null || undefined} onClick={() => void move("SAVED", `已收藏 ${startup.company}。`)}>
              收藏
            </Button>
          )}
          {startup.status !== "CONTACTED" && startup.status !== "DISMISSED" && (
            <Button size="sm" variant="text" aria-disabled={busy !== null || undefined} onClick={() => void move("CONTACTED", `已将 ${startup.company} 标记为已联系。`)}>
              标记为已联系
            </Button>
          )}
          {startup.status === "DISMISSED" || startup.status === "CONTACTED" ? (
            <Button size="sm" variant="text" onClick={() => void move("NEW", `${startup.company} 已回到“待查看”。`)}>
              移回
            </Button>
          ) : (
            <Button size="sm" variant="danger-text" onClick={() => void move("DISMISSED", `已忽略 ${startup.company}。`)}>
              忽略
            </Button>
          )}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-meta">
        {startup.links.map((link) => (
          <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="text-muted underline underline-offset-2 hover:text-ink">
            {link.label} ↗
          </a>
        ))}
        <span className="ml-auto flex items-center gap-4">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-muted underline underline-offset-2 hover:text-ink">
            {open ? "隐藏详情" : "详情与备注"}
          </button>
          <Button size="sm" variant="danger-text" onClick={() => setRemoving(true)}>
            永久删除
          </Button>
        </span>
      </div>
      {open && (
        <div className="flex flex-col gap-4">
          {startup.details && startup.details !== startup.summary && <p className="max-h-80 overflow-y-auto text-sm whitespace-pre-wrap text-document">{startup.details}</p>}
          <Notes id={startup.id} initial={startup.notes} />
        </div>
      )}
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={`永久删除 ${startup.company}？`}
        description="Dossier 会删除关于这家初创公司的记录、邮箱和你的备注，之后的刷新也不会再包含它。你已开始的申请会保留。"
        confirmLabel="永久删除"
        onConfirm={() => void remove()}
      />
    </article>
  );
}

function Notes({ id, initial }: { id: string; initial: string }) {
  const [notes, setNotes] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const save = async () => {
    if (notes === saved) return;
    if (toastResult(await saveStartupNotes({ id, notes })).ok) setSaved(notes);
  };
  return <Textarea label="备注" rows={3} value={notes} maxLength={5_000} onChange={(event) => setNotes(event.target.value)} onBlur={() => void save()} />;
}

function Emails({ emails, company, headline, peopleChecked }: { emails: StartupEmail[]; company: string; headline: string; peopleChecked: boolean }) {  if (emails.length === 0) return null;
  const copy = (email: string) =>
    void navigator.clipboard.writeText(email).then(
      () => toast(`已复制 ${email}。`),
      () => toast("复制失败，请手动选中地址。"),
    );
  return (
    <div className="flex flex-col gap-1.5">
      <ul aria-label="他们公布的邮箱" className="flex flex-col gap-1.5">
        {emails.map((entry) => (
          <li key={entry.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="w-20 text-meta text-muted">{EMAIL_LABEL_NAMES[entry.label]}</span>
            <a href={mailto(entry.email, company, headline)} className="font-medium underline underline-offset-2">
              {entry.email}
            </a>
            <button type="button" onClick={() => copy(entry.email)} className="text-meta text-muted underline underline-offset-2 hover:text-ink">
              复制
            </button>
            {/^https?:\/\//.test(entry.from) && (
              <a href={entry.from} target="_blank" rel="noopener noreferrer" className="text-meta text-muted hover:text-ink">
                公布位置 ↗
              </a>
            )}
          </li>
        ))}
      </ul>
      {peopleChecked && emails.some((entry) => entry.onRequest) && (
        <p className="text-meta text-muted">个人邮箱会在 14 天后删除，除非你给这家初创公司写过信。</p>
      )}
    </div>
  );
}
