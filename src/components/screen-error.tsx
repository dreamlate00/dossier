"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { ScreenMessage } from "@/components/screen-message";
import { Button, buttonClassName } from "@/components/ui/button";

/** What Next.js passes to an `error.tsx`. */
export type ErrorPageProps = {
  error: Error & { digest?: string };
  /** Fetches and renders the screen again. */
  retry: () => void;
};

/**
 * A screen that failed to load (E11-4), with Try again and a way elsewhere.
 * The error itself stays on the server; its digest points to the log entry.
 */
export function ScreenError({
  error,
  retry,
  title,
  children,
  elsewhere = { href: "/", label: "前往总览" },
  standalone,
}: ErrorPageProps & {
  /** Outside the app's shell: see ScreenMessage. */
  standalone?: boolean;
  title: string;
  /** Extra reassurance for this screen, e.g. that a draft is kept. */
  children?: ReactNode;
  elsewhere?: { href: string; label: string };
}) {
  return (
    <ScreenMessage
      title={title}
      standalone={standalone}
      actions={
        <>
          <Button onClick={() => retry()}>重试</Button>
          <Link href={elsewhere.href} className={buttonClassName("secondary")}>
            {elsewhere.label}
          </Link>
        </>
      }
    >
      <p>服务器出了问题。你保存的内容都没有丢失，通常重试即可解决。</p>
      {children}
      {error.digest && (
        <p className="text-meta">
          如果问题持续出现，服务器日志中 <code className="font-mono">{error.digest}</code> 下有详细信息。
        </p>
      )}
    </ScreenMessage>
  );
}
