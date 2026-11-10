"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";

import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { toast } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { useTrackSave } from "@/components/save-tracker";
import { useJob } from "@/hooks/use-job";
import { IMPORT_MAX_BYTES, IMPORT_TOO_BIG } from "@/lib/import-limits";
import type { JobView } from "@/lib/jobs/runner";
import { downloadFrom } from "@/lib/save-file";
import { JOB_RETENTION_OPTIONS } from "@/lib/settings";

import { deleteEverything, startZippingPdfs, updateSettings } from "./actions";
import { SettingsSectionIntro } from "./settings-screen";

type ZipResult = { file: string; fileName: string; documents: number };
/** Nightly backups (E10-7) as the server sees them. */
export type BackupStatus = {
  on: boolean;
  retentionDays: number;
  /** DOSSIER_DATA_DIR/backups */
  dir: string;
  /** "today at 03:00", or null before the first one. */
  lastRun: string | null;
  /** Why the last one failed, if it did. */
  problem: string | null;
  /** In the desktop app on this computer, which isn't always on at 03:00 (#325). */
  onlyWhileOpen?: boolean;
};

type Summary = { applications: number; roles: number; skills: number; themes: number; notes: number };
type Preview = { file: File; incoming: Summary; current: Summary; exportedAt: string };

const count = (n: number, unit: string) => `${n} ${unit}`;
/** "8 applications, 3 roles, 12 skills and 1 custom theme" */
function describe({ applications, roles, skills, themes }: Summary): string {
  const parts = [count(applications, "份申请"), count(roles, "段工作经历"), count(skills, "项技能")];
  if (themes > 0) parts.push(count(themes, "个自定义主题"));
  return parts.join("、");
}

/** An import request's answer: the JSON, or a plain error. */
async function send(file: File, preview: boolean): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const response = await fetch(`/api/import${preview ? "?preview=1" : ""}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: file,
    });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (response.status === 413) return { ok: false, error: typeof body?.error === "string" ? body.error : "这个文件太大，服务器无法接收。" };
    if (!response.ok || !body) return { ok: false, error: typeof body?.error === "string" ? body.error : "导入失败，请重试。" };
    return { ok: true, data: body };
  } catch {
    return { ok: false, error: "你似乎离线了。请在网络恢复后重试。" };
  }
}

/**
 * Settings → Your data (E10-4 to E10-8, SET-10, SET-11): take everything
 * out, bring it back, keep backups, or delete it all.
 */
export function DataSection({
  hasApiKey,
  exportName,
  backups,
  jobRetentionHours,
}: {
  hasApiKey: boolean;
  exportName: string;
  backups: BackupStatus;
  /** How long finished background jobs are kept. */
  jobRetentionHours: number;
}) {
  const [includeKey, setIncludeKey] = useState(false);
  const router = useRouter();
  const track = useTrackSave();
  const [nightly, setNightly] = useState(backups.on);
  const [retention, setRetention] = useState(jobRetentionHours);
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [importing, setImporting] = useState(false);
  const [zipJob, setZipJob] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // E10-5: follow the zip; when it's ready, offer it.
  const zip = useJob<ZipResult>(zipJob, 0, (job: JobView<ZipResult>) => {
    if (job.status === "FAILED") toast(job.error ?? "无法创建压缩包，请重试。");
    if (job.status === "DONE" && job.result) {
      toast(`${job.result.fileName} 已准备好。`, {
        action: { label: "下载", onClick: () => downloadFrom(`/api/downloads/${job.id}`) },
      });
    }
  });
  const zipping = starting || (zip !== null && zip.status !== "DONE" && zip.status !== "FAILED");

  // E10-6: read the file, say what it replaces, and only then import.
  const chooseFile = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) return toast(IMPORT_TOO_BIG);
    setImporting(true);
    const result = await send(file, true);
    setImporting(false);
    if (!result.ok) return toast(result.error);
    setPreview({ file, ...(result.data as Omit<Preview, "file">) });
  };

  const runImport = async (file: File) => {
    setImporting(true);
    toast("正在备份你的数据，然后导入…");
    const result = await send(file, false);
    setImporting(false);
    if (!result.ok) return toast(result.error);
    toast(`已导入。你之前的数据已备份为 ${String(result.data.backup)}。`);
    router.refresh();
  };

  const switchBackups = (on: boolean) => {
    setNightly(on);
    void track(updateSettings({ nightlyBackup: on })).then((result) => {
      if (!result.ok) {
        setNightly(!on);
        toast(result.error);
      }
    });
  };

  const changeRetention = (hours: number) => {
    const before = retention;
    setRetention(hours);
    void track(updateSettings({ jobRetentionHours: hours })).then((result) => {
      if (!result.ok) {
        setRetention(before);
        toast(result.error);
      }
    });
  };

  const zipAll = async () => {
    setStarting(true);
    const result = await startZippingPdfs({});
    setStarting(false);
    if (!result.ok) return toast(result.error);
    setZipJob(result.data.jobId);
    toast(`正在压缩 ${result.data.documents} 份文档，稍等片刻。`);
  };

  return (
    <>
      <SettingsSectionIntro title="你的数据">
        你输入的所有内容都保存在这台服务器的一个数据库里，绝不出售：也没有人可卖。离开服务器的内容只会发往你选择的 AI 服务和职位来源、你连接的 Google（如果连接了 Gmail），以及每日使用统计和更新检查（见“关于”）。
      </SettingsSectionIntro>
      <Card padding="none" className="flex flex-col px-7 pt-1.5 pb-2.5">
        <DataRow
          title="导出全部数据"
          description="档案、申请、文档和主题，全部打包为一个 JSON 文件。便于备份或迁移服务器。"
          action={
            <DownloadPdfButton
              variant="secondary"
              size="sm"
              href={`/api/export${includeKey ? "?apiKey=1" : ""}`}
              held={false}
              progress={`正在准备 ${exportName}…`}
            >
              导出
            </DownloadPdfButton>
          }
        >
          {hasApiKey && (
            <Checkbox
              className="pt-1"
              label="包含我的 API 密钥"
              checked={includeKey}
              onChange={(event) => setIncludeKey(event.target.checked)}
              hint={
                includeKey
                  ? "你的 API 密钥（AI 服务和职位搜索）会以明文写入文件，任何拿到文件的人都能使用。请妥善保管。"
                  : "默认不包含：另一个服务器本来也无法读取加密副本。"
              }
            />
          )}
        </DataRow>
        <DataRow
          title="下载全部 PDF"
          description="所有定制简历和求职信，按公司分类打包。"
          action={
            <Button variant="secondary" size="sm" aria-disabled={zipping || undefined} onClick={() => !zipping && void zipAll()}>
              {zipping ? "正在压缩…" : "下载"}
            </Button>
          }
        >
          {zipping && zip?.step && (
            <p role="status" className="text-meta text-muted">
              {zip.step}…
            </p>
          )}
          {zip?.status === "DONE" && zip.result && (
            <p>
              <a href={`/api/downloads/${zip.id}`} download className={buttonClassName("text", "sm", "underline underline-offset-2")}>
                下载 {zip.result.fileName}
              </a>
            </p>
          )}
        </DataRow>
        <DataRow
          title="导入"
          description="从导出文件恢复。当前数据会先备份。"
          action={
            <>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => void chooseFile(event.target.files?.[0])}
              />
              <Button variant="secondary" size="sm" aria-disabled={importing || undefined} onClick={() => !importing && fileInput.current?.click()}>
                {importing ? "正在导入…" : "选择文件"}
              </Button>
            </>
          }
        />
        <DataRow
          title="保留任务数据"
          description="AI 为某项任务收到和撰写的内容：职位描述、简历文本、未转成申请的草稿。它们会保留一段时间供刷新和撤销使用，之后删除。申请会一直保留自己的文档，直到你删除它们。"
          action={
            <Select
              aria-label="保留任务数据"
              value={retention}
              onChange={(event) => changeRetention(Number(event.target.value))}
            >
              {JOB_RETENTION_OPTIONS.map((option) => (
                <option key={option.hours} value={option.hours}>
                  {option.label}
                </option>
              ))}
            </Select>
          }
        />
        <div className="flex flex-col gap-2 border-t border-line py-4">
          <Toggle
            label="每晚备份"
            description={
              nightly
                ? `在 ${backups.dir} 中保留 ${backups.retentionDays} 天。${
                    backups.lastRun ? `上次运行于 ${backups.lastRun}。` : "第一次将在今晚 03:00 运行。"
                  }${backups.onlyWhileOpen ? " 在本机上，仅在 Dossier 打开时运行：如果某晚关闭了，会在你打开后不久补上。" : ""}`
                : "已关闭。你将只有自己导出的数据。"
            }
            checked={nightly}
            onCheckedChange={switchBackups}
          />
          {nightly && backups.problem && (
            <p role="alert" className="rounded-control bg-danger-surface px-3 py-2 text-meta text-error">
              上次备份失败：{backups.problem}
            </p>
          )}
        </div>
      </Card>
      <DangerZone />
      {preview && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setPreview(null)}
          title="用这份导出替换全部数据？"
          description={
            <>
              该文件导出于 {new Date(preview.exportedAt).toLocaleDateString("zh-CN", { day: "numeric", month: "long", year: "numeric" })}，包含{" "}
              {describe(preview.incoming)}。它将替换你的档案、设置以及 {describe(preview.current)}。当前数据会先备份。
            </>
          }
          confirmLabel="导入并替换"
          onConfirm={() => void runImport(preview.file)}
        />
      )}
    </>
  );
}

/** One row of the data card: what it does on the left, its control on the right. */
export function DataRow({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: ReactNode;
  action: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-t border-line py-4 first:border-t-0">
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex min-w-[220px] flex-1 flex-col gap-[3px]">
          <h3 className="text-field">{title}</h3>
          <p className="text-meta text-muted">{description}</p>
        </div>
        <div className="flex-none">{action}</div>
      </div>
      {children}
    </div>
  );
}

const CONFIRMATION = "DELETE";

/** "Delete everything" (E10-8, SET-11): typed confirmation, then gone for good. */
function DangerZone() {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const ready = typed === CONFIRMATION;

  const deleteAll = async () => {
    if (!ready) return toast("请输入大写的 DELETE 以确认。");
    setDeleting(true);
    // On success the action takes you to the empty dashboard.
    const result = await deleteEverything({ confirm: CONFIRMATION });
    setDeleting(false);
    if (result && !result.ok) toast(result.error);
  };

  return (
    <section
      aria-labelledby="danger-heading"
      className="flex flex-col gap-3.5 rounded-panel border border-danger-line bg-danger-surface px-7 py-[22px]"
    >
      <div className="flex flex-col gap-1">
        <h3 id="danger-heading" className="text-[15px] font-medium text-error-strong">
          删除全部数据
        </h3>
        <p className="text-control text-muted">
          从这台服务器删除你的档案、所有申请和文档、设置以及备份。此操作无法撤销，如果可能想恢复，请先导出。
        </p>
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="输入 DELETE 以确认"
            placeholder="输入 DELETE 以确认"
            // Opened on request, so the box takes focus.
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void deleteAll();
              else if (event.key === "Escape") setConfirming(false);
            }}
            className="min-w-0 flex-[1_1_200px] rounded-control border border-line-input bg-input px-3 py-2.5 font-mono text-[13.5px] focus-visible:border-error-strong focus-visible:outline-offset-0"
          />
          <Button
            variant="danger"
            size="sm"
            aria-disabled={!ready || deleting || undefined}
            onClick={() => !deleting && void deleteAll()}
            className={ready ? undefined : "bg-danger-disabled hover:bg-danger-disabled"}
          >
            {deleting ? "正在删除…" : "永久删除"}
          </Button>
          <Button
            variant="text"
            size="sm"
            className="px-3!"
            onClick={() => {
              setConfirming(false);
              setTyped("");
            }}
          >
            取消
          </Button>
        </div>
      ) : (
        <div>
          <Button variant="danger-outline" size="sm" onClick={() => setConfirming(true)}>
            删除全部数据…
          </Button>
        </div>
      )}
    </section>
  );
}
