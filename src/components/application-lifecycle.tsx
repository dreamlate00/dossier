"use client";

import type { RefObject } from "react";

import { deleteApplication, setArchived } from "@/lib/application-actions";

import { toast, toastResult } from "./toast";
import { ConfirmDialog } from "./ui/confirm-dialog";

/**
 * Archives an application or brings it back (E9-5), with Undo on the
 * toast. Returns whether it worked.
 */
export async function archiveApplication(id: string, archived: boolean): Promise<boolean> {
  const result = await setArchived({ id, archived });
  if (!result.ok) {
    toast(result.error);
    return false;
  }
  if (archived) {
    toast("已归档。它已离开看板，但仍计入总览统计。", {
      action: { label: "撤销", onClick: () => void setArchived({ id, archived: false }).then(toastResult) },
    });
  } else {
    toast("已回到看板。");
  }
  return true;
}

/** "Delete…": asks first, since the application, its documents, chat and notes can't come back. */
export function DeleteApplicationDialog({
  id,
  open,
  onOpenChange,
  onDeleted,
  returnFocusTo,
}: {
  id: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
  /** The menu button it was opened from. */
  returnFocusTo?: RefObject<HTMLElement | null>;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="删除这份申请？"
      description="它的定制简历和求职信、对话记录、你的备注、历史记录以及 Gmail 邮件都会一并删除。此操作无法撤销。若只是想暂时移开，请改为归档。"
      confirmLabel="删除申请"
      returnFocusTo={returnFocusTo}
      onConfirm={async () => {
        const result = await deleteApplication({ id });
        if (!result.ok) return toast(result.error);
        toast("申请已删除。");
        onDeleted?.();
      }}
    />
  );
}
