"use client";

import { Dialog } from "radix-ui";
import { useRef, useState } from "react";

import { toast } from "@/components/toast";
import { buttonClassName } from "@/components/ui/button";

import { chooseUsagePing } from "./actions";

/** PRIVACY.md's section on the usage ping, for the rest of what the question says. */
export const USAGE_PING_PRIVACY_URL = "https://github.com/AienTech/dossier/blob/main/PRIVACY.md#usage-ping";

const LINK = "font-medium text-ink underline underline-offset-2";

/**
 * Asks once after sign-in whether to send the usage ping (#172). Consent has
 * to be a free choice: both answers look the same, neither has focus at
 * first, and closing the dialog (Escape, or a click outside) is a no. Its
 * wording is USAGE_PING_TEXT_VERSION: change that with it.
 */
export function UsagePingDialog({ host }: { host: string }) {
  const [open, setOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const content = useRef<HTMLDivElement>(null);

  const answer = async (send: boolean) => {
    if (saving) return;
    setSaving(true);
    const result = await chooseUsagePing({ send });
    setSaving(false);
    if (!result.ok) return toast(result.error);
    setOpen(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && void answer(false)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          ref={content}
          tabIndex={-1}
          onOpenAutoFocus={(event) => {
            // The dialog itself takes focus, so neither answer looks preselected.
            event.preventDefault();
            content.current?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(520px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-dialog border border-line-popover bg-card p-6 shadow-menu focus:outline-none"
        >
          <Dialog.Title className="font-serif text-[22px] leading-tight">发送每日使用统计？</Dialog.Title>
          <Dialog.Description asChild>
            <div className="flex flex-col gap-2.5 text-sm text-muted">
              <p>
                在你使用 Dossier 的每一天，服务器会向 <span className="text-ink">{host}</span> 发送一次随机安装 ID 和版本号，让项目了解有多少安装在使用、使用频率如何。
              </p>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                <li>除此之外不发送任何内容：没有档案、文档、申请、设置或服务器地址。接收方不会保存统计请求的来源地址。</li>
                <li>它会发送给 Dossier 项目维护者位于德国的项目自有服务器。途中没有其他服务处理。</li>
                <li>保留的数据一年后删除。</li>
              </ul>
              <p>
                除非你选择「发送使用统计」，否则不会发送任何内容。你可以随时在 设置 → 关于 中改变主意，或用服务器上的 DOSSIER_TELEMETRY 控制。若要删除已保留的记录，请把安装 ID 发送到{" "}
                <a href="mailto:dossier.app@pm.me" className={LINK}>
                  dossier.app@pm.me
                </a>
                。{" "}
                <a href={USAGE_PING_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
                  更多见隐私说明 <span className="sr-only">（在新标签页中打开）</span>
                </a>
              </p>
            </div>
          </Dialog.Description>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <button type="button" className={buttonClassName("secondary", "sm")} disabled={saving} onClick={() => void answer(false)}>
              不发送
            </button>
            <button type="button" className={buttonClassName("secondary", "sm")} disabled={saving} onClick={() => void answer(true)}>
              发送使用统计
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
