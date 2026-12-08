"use client";

import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";

import { toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import type { DocumentKind, VersionCause } from "@/generated/prisma/enums";
import type { Unit } from "@/lib/application-data";
import { formatShortDate } from "@/lib/dates";
import { DOCUMENT_LABELS } from "@/lib/file-name";

import { listVersions, loadVersion } from "./actions";

type Version = { id: string; cause: VersionCause; detail: string; createdAt: string };

/** A version as the preview shows it (E8-10). */
export type ViewedVersion = { document: DocumentKind; id: string; units: Unit[]; label: string; when: string };

/** "29 Sep, 14:05", in the browser's time zone, dated as elsewhere in the app. */
export function versionTime(iso: string): string {
  const date = new Date(iso);
  return `${formatShortDate(date)}, ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/** What made a version, in words. */
export function versionLabel({ cause, detail }: Pick<Version, "cause" | "detail">): string {
  switch (cause) {
    case "WRITTEN":
      return "由 AI 撰写";
    case "TRIMMED":
      return "为符合页数限制而删减";
    case "REGENERATED":
      return detail ? `重写“${detail}”` : "重写了一个部分";
    case "REFINED":
      return detail ? `通过对话修改：“${detail}”` : "通过对话修改";
    case "UNDONE":
      return "撤销了一次 AI 修改";
    case "BEFORE_RESTORE":
      return "恢复前的版本";
    case "RESTORED":
      return detail ? `恢复 ${versionTime(detail)} 的版本` : "恢复了较早的版本";
  }
}

/**
 * The versions of a tailored document (E8-10, APP-13), newest first: each AI
 * change and each restore, with when and why. Any of them can be opened in
 * the preview, and restored from there.
 */
export function VersionHistory({
  applicationId,
  document,
  onOpenChange,
  onView,
}: {
  applicationId: string;
  /** The document whose history is open; null when it's closed. */
  document: DocumentKind | null;
  onOpenChange: (open: boolean) => void;
  onView: (version: ViewedVersion) => void;
}) {
  // The versions, or why they couldn't be read.
  const [versions, setVersions] = useState<Version[] | string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    if (!document) return;
    let current = true;
    void listVersions({ id: applicationId, document }).then((result) => {
      if (!current) return;
      setVersions(result.ok ? result.data : result.error);
    });
    return () => {
      current = false;
      setVersions(null);
    };
  }, [applicationId, document]);

  const view = async (version: Version) => {
    setOpening(version.id);
    const result = toastResult(await loadVersion({ id: applicationId, versionId: version.id }));
    setOpening(null);
    if (!result.ok) return;
    onView({ document: result.data.document, id: version.id, units: result.data.units, label: versionLabel(version), when: versionTime(version.createdAt) });
  };

  const name = DOCUMENT_LABELS[document ?? "RESUME"].toLowerCase();
  return (
    <Dialog.Root open={document !== null} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
        <Dialog.Content className="fixed top-0 right-0 z-50 flex h-full w-[min(400px,100vw)] flex-col gap-4 overflow-auto border-l border-line-popover bg-card p-6 shadow-menu">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Dialog.Title className="font-serif text-[22px] leading-tight">编辑历史：{name}</Dialog.Title>
              <Dialog.Description className="text-sm text-muted">
                每次 AI 修改和每次恢复前都会保存一个版本。你自己的编辑会体现在当前版本中。
              </Dialog.Description>
            </div>
            <Dialog.Close className="rounded-control px-2 py-1 text-sm text-muted hover:bg-hover hover:text-ink">关闭</Dialog.Close>
          </div>
          {versions === null ? (
            <p role="status" className="text-sm text-muted">
              正在加载历史…
            </p>
          ) : typeof versions === "string" ? (
            <p role="alert" className="text-sm text-error">
              {versions}
            </p>
          ) : versions.length === 0 ? (
            <p className="text-sm text-muted">还没有历史版本。下次 AI 修改时会保存第一个版本。</p>
          ) : (
            <ol aria-label="版本" className="flex flex-col">
              {versions.map((version, index) => (
                <li key={version.id} className="flex items-start justify-between gap-3 border-t border-line py-3">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm break-words">{versionLabel(version)}</span>
                    <span className="text-meta text-muted tabular-nums">
                      {versionTime(version.createdAt)}
                      {index === 0 && " · 最新"}
                    </span>
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`查看 ${versionTime(version.createdAt)} 的版本`}
                    aria-disabled={opening !== null || undefined}
                    onClick={() => void (opening ? undefined : view(version))}
                  >
                    {opening === version.id ? "正在打开…" : "查看"}
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
