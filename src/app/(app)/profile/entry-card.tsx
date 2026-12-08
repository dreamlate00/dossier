"use client";

import { useId, type ReactNode } from "react";

import { DragHandle, MoveButton } from "@/components/reorder-controls";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export { DragHandle };

/** What an entry needs to be reordered (E4-9): its drag handle, and where it is for the Move buttons. */
export type Reorder = {
  handle: ReactNode;
  first: boolean;
  last: boolean;
  moveUp: () => void;
  moveDown: () => void;
};

/**
 * A collapsible entry, used for experience, education and references
 * (PRO-5): the closed card shows a summary; the open one shows the fields
 * and Done. Edit/Remove sit on the right of the header on every card;
 * the title/header is a button with `aria-expanded`.
 */
export function EntryCard({
  title,
  subtitle,
  meta,
  footnote,
  open,
  onToggle,
  onRemove,
  reorder,
  children,
}: {
  title: string;
  subtitle: string;
  meta?: string;
  /** An extra line on the closed card, e.g. the attached skills. */
  footnote?: string;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  /** A drag handle and Move up/down buttons, where entries can be reordered (E4-9). */
  reorder?: Reorder;
  children: ReactNode;
}) {
  const bodyId = useId();
  return (
    <div
      className={cn(
        "overflow-hidden rounded-panel border bg-card",
        open ? "border-ink/30" : "border-line-card",
      )}
    >
      <div className="flex">
        {reorder?.handle}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
          className={cn(
            "flex min-w-0 flex-1 items-baseline gap-4 py-5 pr-3 text-left focus-visible:-outline-offset-2",
            reorder ? "pl-3" : "pl-6",
          )}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <span className="text-[15.5px] font-medium">{title}</span>
            <span className="text-control text-muted">{subtitle || "尚未填写"}</span>
            {meta && <span className="text-meta text-muted tabular-nums">{meta}</span>}
            {footnote && <span className="mt-[3px] text-label text-muted">{footnote}</span>}
          </span>
        </button>
        <span className="flex flex-none flex-col items-end justify-center gap-1.5 pr-2">
          <button
            type="button"
            aria-label={`${open ? "收起" : "编辑"}“${title}”`}
            onClick={onToggle}
            className="text-meta text-muted hover:text-ink"
          >
            {open ? "收起" : "编辑"}
          </button>
          <button
            type="button"
            aria-label={`删除“${title}”`}
            onClick={onRemove}
            className="text-meta text-danger hover:text-error-strong"
          >
            删除
          </button>
        </span>
        {reorder && (
          <span className="flex flex-none flex-col justify-center gap-0.5 pr-3">
            <MoveButton label={`上移“${title}”`} disabled={reorder.first} onClick={reorder.moveUp}>
              ↑
            </MoveButton>
            <MoveButton label={`下移“${title}”`} disabled={reorder.last} onClick={reorder.moveDown}>
              ↓
            </MoveButton>
          </span>
        )}
      </div>
      {open && (
        <div id={bodyId} className="flex flex-col gap-5 border-t border-line px-6 pt-[22px] pb-6">
          {children}
          <div className="flex items-center justify-end">
            <Button variant="secondary" size="sm" className="bg-input" onClick={onToggle}>
              完成
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** "+ Add a role": the dashed button under a list of entries. */
export function AddEntryButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-panel border border-dashed border-line-strong p-4 text-center text-sm hover:border-line-strong hover:bg-ink/[0.03] disabled:cursor-wait disabled:opacity-60"
    >
      + {children}
    </button>
  );
}

/** Shown when a list has no entries yet. */
export function EmptyEntries() {
  return (
    <div className="rounded-panel border border-dashed border-line-strong p-9 text-center text-sm text-muted">
      这里还没有内容。在下方添加第一条。
    </div>
  );
}
