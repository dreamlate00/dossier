"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { PageHeader } from "@/components/page-header";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AiProvider } from "@/generated/prisma/enums";
import { useJob } from "@/hooks/use-job";
import { providerOption } from "@/lib/ai/provider-options";
import { retry } from "@/lib/jobs/actions";
import type { ImportProfileResult } from "@/lib/jobs/import-profile";
import { messages } from "@/lib/messages";
import { citationText } from "@/lib/citation";
import { BASICS_FIELDS, formatDateRange, formatMonthYear, languageLevelLabel, type BasicsField } from "@/lib/profile";
import { BASICS_LABELS, IMPORT_PROFILE_STEPS, importCounts, type ImportedProfile, type ImportMode } from "@/lib/profile-import";

import { JobProgress, jobStep } from "../../new/job-progress";
import { applyProfileImport, discardProfileImport } from "../actions";


/**
 * Import a profile from a resume file (E4-10): choose a PDF, Word or Markdown file, wait
 * while the AI sorts its text, then look at everything it found and merge it
 * into the profile or replace the profile with it. Nothing goes into the
 * profile before; the reading is deleted once it's used or set aside.
 */
export function ProfileImport({
  aiReady,
  provider,
  initialJobId,
  keptFor,
  inGuide = false,
}: {
  aiReady: boolean;
  provider: AiProvider;
  initialJobId: string | null;
  /** How long an unused reading is kept (Settings → Your data), e.g. "24 hours". */
  keptFor: string;
  /** Inside the setup guide (E21-6): no page header, and on to the guide's last step once it's in. */
  inGuide?: boolean;
}) {
  const router = useRouter();
  const [jobId, setJobId] = useState(initialJobId);
  const [revision, setRevision] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const job = useJob<ImportProfileResult>(jobId, revision);
  const fileId = useId();

  const phase = !jobId ? "choose" : job?.status === "DONE" && job.result ? "preview" : "reading";

  // E11-3: each phase replaces the last one's controls, so focus goes to its heading.
  const area = useRef<HTMLDivElement>(null);
  const shownPhase = useRef(phase);
  useEffect(() => {
    if (shownPhase.current === phase) return;
    shownPhase.current = phase;
    area.current?.querySelector<HTMLElement>("h2[tabindex], input[type=file]")?.focus();
  }, [phase]);

  const follow = (id: string | null) => {
    setJobId(id);
    const here = inGuide ? "/welcome?step=profile" : "/profile/import";
    router.replace(id ? `${here}${inGuide ? "&" : "?"}job=${id}` : here);
  };

  // "Choose another file": the reading goes, with the resume's text.
  const startOver = () => {
    if (jobId) void discardProfileImport({ jobId });
    follow(null);
  };

  async function read() {
    if (!file) return toast("请先选择简历文件。");
    setUploading(true);
    try {
      const response = await fetch("/api/profile/import", {
        method: "POST",
        body: file,
        headers: { "content-type": file.type || "application/octet-stream" },
      });
      const body = (await response.json().catch(() => null)) as { jobId?: string; error?: string } | null;
      if (!response.ok || !body?.jobId) return toast(body?.error ?? messages.unexpected);
      follow(body.jobId);
    } catch {
      toast(messages.offline);
    } finally {
      setUploading(false);
    }
  }

  async function apply(mode: ImportMode) {
    if (!jobId) return;
    setApplying(true);
    const result = toastResult(await applyProfileImport({ jobId, mode }));
    setApplying(false);
    if (result.ok) router.push(inGuide ? "/welcome?step=done" : "/profile");
  }

  return (
    <>
      {!inGuide && (
        <PageHeader
          title="从简历导入"
          description={`用一份已有的简历快速建立个人档案。在你查看识别结果之前，不会有任何内容写入档案。文件文本会在你做出选择后删除，若不处理则保留 ${keptFor}。`}
          actions={
            <Link href="/profile" className={buttonClassName("secondary")}>
              返回个人档案
            </Link>
          }
        />
      )}
      <div ref={area} className={inGuide ? "flex flex-col gap-6" : "flex max-w-[816px] flex-col gap-6 px-10 pb-20"}>
        {phase === "choose" && (
          <Card className="flex flex-col items-start gap-5">
            {!aiReady && (
              <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
                还没有设置 AI 服务，因此无法读取简历。{" "}
                <Link href={inGuide ? "/welcome?step=ai" : "/settings?section=ai"} className="font-medium text-warning underline underline-offset-2">
                  {inGuide ? "在 AI 步骤中选择" : "在 设置 → AI 服务 中选择"}
                </Link>
              </p>
            )}
            {aiReady && !providerOption(provider).local && (
              <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
                简历文本（包括联系方式）会发送到 {providerOption(provider).vendor ?? "你的 AI 服务器"}，用于整理到你的档案中。
              </p>
            )}
            <div className="flex flex-col gap-2">
              <label htmlFor={fileId} className="text-label text-muted">
                你的简历，PDF、Word（.docx）或 Markdown（.md）
              </label>
              <input
                id={fileId}
                type="file"
                accept=".pdf,.docx,.md,.markdown,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                className="text-sm file:mr-3 file:rounded-control file:border file:border-line-control file:bg-input file:px-3 file:py-2 file:text-sm file:text-ink hover:file:border-line-strong"
              />
            </div>
            <Button aria-disabled={!aiReady || !file || uploading || undefined} onClick={() => void (aiReady && !uploading ? read() : undefined)}>
              {uploading ? "正在发送…" : "读取我的简历 →"}
            </Button>
          </Card>
        )}

        {phase === "reading" && (
          <JobProgress
            title="正在读取简历…"
            steps={IMPORT_PROFILE_STEPS}
            current={jobStep(IMPORT_PROFILE_STEPS, job)}
            error={job?.status === "FAILED" ? job.error : null}
            onRetry={() => void retry({ id: jobId! }).then((result) => toastResult(result).ok && setRevision((count) => count + 1))}
            onBack={startOver}
            backLabel="← 选择其他文件"
          />
        )}

        {phase === "preview" && job?.result && (
          <>
            <Preview profile={job.result.profile} />
            <Card className="flex flex-col gap-4">
              <p className="text-sm text-muted">
                <strong className="font-medium text-ink">合并</strong>会把这里的内容全部加入档案；若档案中已有相同的细节、职位、学位或推荐人，以简历为准。<strong className="font-medium text-ink">替换</strong>会先清空你的档案。
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button aria-disabled={applying || undefined} onClick={() => void (applying ? undefined : apply("merge"))}>
                  合并到我的档案
                </Button>
                <Button variant="secondary" aria-disabled={applying || undefined} onClick={() => setConfirmReplace(true)}>
                  替换我的档案…
                </Button>
                <Button variant="text" onClick={startOver}>
                  选择其他文件
                </Button>
              </div>
            </Card>
            <ConfirmDialog
              open={confirmReplace}
              onOpenChange={setConfirmReplace}
              title="替换你的档案？"
              description="你的基本信息、技能、语言、职位、项目、教育经历、证书、出版物和推荐人会先被移除，然后档案中只保留从简历读取到的内容。你自建的版块和信息会保留，申请及其文档也保持不变。"
              confirmLabel="替换我的档案"
              onConfirm={() => void apply("replace")}
            />
          </>
        )}
      </div>
    </>
  );
}

/** Everything read from the resume, with what couldn't be found in it marked. */
function Preview({ profile }: { profile: ImportedProfile }) {
  // In the order of the Basics form, whatever order the model answered in.
  const basics = BASICS_FIELDS.flatMap((field): [BasicsField, string][] => (profile.basics[field] ? [[field, profile.basics[field]]] : []));
  return (
    <Card className="flex flex-col gap-7">
      <div className="flex flex-col gap-1">
        {/* Takes focus when the preview appears (E11-3). */}
        <h2 tabIndex={-1} className="font-serif text-section">
          简历里写了这些
        </h2>
        <p className="text-meta text-muted">{importCounts(profile)}。标有“待核对”的内容并非文件原文。</p>
      </div>

      {profile.leftOut.length > 0 && (
        <Section title="未采用">
          <p className="text-meta text-muted">AI 给出了这些内容，但文件中并未提及，因此没有保留：</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {profile.leftOut.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Section>
      )}

      {basics.length > 0 && (
        <Section title="基本信息">
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 text-sm">
            {basics.map(([field, value]) => (
              <div key={field} className="contents">
                <dt className="text-muted">{BASICS_LABELS[field]}</dt>
                <dd className="whitespace-pre-line">{value}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {profile.skills.length > 0 && (
        <Section title="技能">
          <ul className="flex flex-wrap gap-2 text-sm">
            {profile.skills.map((skill) => (
              <li key={skill.name} className="rounded-full border border-line-field bg-input px-3 py-1">
                {skill.name}
                {!skill.found && (
                  <>
                    {" "}
                    <Check>不在文件中</Check>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {profile.languages.length > 0 && (
        <Section title="语言">
          <ul className="flex flex-col gap-1 text-sm">
            {profile.languages.map((language) => (
              <li key={language.name}>
                {language.name}: {languageLevelLabel(language.level)}
                {!language.levelGiven && <span className="text-muted">（未给出水平；随时可以修改）</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {profile.experience.length > 0 && (
        <Section title="工作经历">
          {profile.experience.map((entry, index) => (
            <Entry
              key={index}
              title={[entry.role, entry.company].filter(Boolean).join(" · ")}
              meta={[entry.volunteering ? "志愿服务" : "", entry.location, formatDateRange(entry, { locale: "zh-CN", present: "至今" })].filter(Boolean).join(" · ")}
              unverified={entry.unverified}
            >
              {entry.descriptor && <p className="text-muted italic">{entry.descriptor}</p>}
              {entry.bullets && (
                <ul className="list-disc pl-5">
                  {entry.bullets.split("\n").map((line, lineIndex) => (
                    <li key={lineIndex}>{line}</li>
                  ))}
                </ul>
              )}
              {entry.skills.length > 0 && <p className="text-muted">技能：{entry.skills.join(" · ")}</p>}
            </Entry>
          ))}
        </Section>
      )}

      {profile.projects.length > 0 && (
        <Section title="项目">
          {profile.projects.map((entry, index) => (
            <Entry
              key={index}
              title={entry.name}
              meta={[entry.link, formatDateRange(entry, { locale: "zh-CN", present: "至今" })].filter(Boolean).join(" · ")}
              unverified={entry.unverified}
            >
              {entry.bullets && (
                <ul className="list-disc pl-5">
                  {entry.bullets.split("\n").map((line, lineIndex) => (
                    <li key={lineIndex}>{line}</li>
                  ))}
                </ul>
              )}
              {entry.skills.length > 0 && <p className="text-muted">技能：{entry.skills.join(" · ")}</p>}
            </Entry>
          ))}
        </Section>
      )}

      {profile.education.length > 0 && (
        <Section title="教育经历">
          {profile.education.map((entry, index) => (
            <Entry
              key={index}
              title={[entry.degree, entry.school].filter(Boolean).join(" · ")}
              meta={formatDateRange(entry, { locale: "zh-CN", present: "至今" })}
              unverified={entry.unverified}
            >
              {entry.notes && <p>{entry.notes}</p>}
            </Entry>
          ))}
        </Section>
      )}

      {profile.certifications.length > 0 && (
        <Section title="证书">
          {profile.certifications.map((entry, index) => (
            <Entry
              key={index}
              title={[entry.name, entry.issuer].filter(Boolean).join(" · ")}
              meta={formatMonthYear(entry.year, entry.month, { locale: "zh-CN" })}
              unverified={entry.unverified}
            >
              {(entry.credentialId || entry.link) && <p>{[entry.credentialId, entry.link].filter(Boolean).join(" · ")}</p>}
            </Entry>
          ))}
        </Section>
      )}

      {profile.publications.length > 0 && (
        <Section title="出版物">
          {profile.publications.map((entry, index) => (
            <Entry key={index} title={citationText(entry.citation)} meta={entry.link} unverified={entry.unverified} />
          ))}
        </Section>
      )}

      {profile.references.length > 0 && (
        <Section title="推荐人">
          {profile.references.map((entry, index) => (
            <Entry
              key={index}
              title={entry.name}
              meta={[entry.relation, entry.company, entry.email, entry.phone].filter(Boolean).join(" · ")}
              unverified={entry.unverified}
            />
          ))}
        </Section>
      )}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-5">
      <h3 className="text-[15px] font-medium">{title}</h3>
      {children}
    </section>
  );
}

function Entry({ title, meta, unverified, children }: { title: string; meta: string; unverified: string[]; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <p className="font-medium">
        {title}
        {unverified.length > 0 && (
          <>
            {" "}
            <Check>{unverified.map((word) => `“${word}”`).join("、")} 不在文件中</Check>
          </>
        )}
      </p>
      {meta && <p className="text-meta text-muted tabular-nums">{meta}</p>}
      {children}
    </div>
  );
}

/** "check": something the model returned that the file's text doesn't contain. */
function Check({ children }: { children: ReactNode }) {
  return (
    <span className="ml-2 rounded-full bg-warning-surface px-2 py-0.5 text-xs font-normal text-warning">
      待核对<span className="sr-only">：{children}</span>
    </span>
  );
}
