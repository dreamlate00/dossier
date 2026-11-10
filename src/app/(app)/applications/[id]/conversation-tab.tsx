"use client";

import { Conversation } from "@/components/email/conversation";
import type { EmailView } from "@/lib/google/inbox-data";

/**
 * The Conversation tab (E15-3): the application's mail through Gmail, with
 * the AI's reading of each reply and a drafted answer for the newest one.
 */
export function ConversationTab({ emails, aiReady, timeZone, reading }: { emails: EmailView[]; aiReady: boolean; timeZone?: string; reading: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-4 overflow-auto bg-canvas px-10 pt-11 pb-16">
      <div className="flex w-full max-w-[680px] flex-wrap justify-between gap-x-3 gap-y-1 text-meta text-muted">
        <span>沟通记录</span>
        <span>{reading ? "来自你的 Gmail · 每隔几分钟检查一次" : "读取回复已在 设置 → Google 中关闭"}</span>
      </div>
      <div className="w-full max-w-[680px]">
        {emails.length === 0 ? (
          <p className="rounded-panel border border-line-card bg-card px-7 py-7 text-sm text-muted">
            还没有邮件。在“邮件”标签页用 Gmail 发送申请后，回复会显示在这里。
          </p>
        ) : (
          <Conversation emails={emails} aiReady={aiReady} timeZone={timeZone} />
        )}
      </div>
    </div>
  );
}
