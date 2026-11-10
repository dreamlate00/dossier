"use client";

import { useEffect } from "react";

/**
 * The sign-in page in the system browser, when Dossier runs in the desktop
 * app on this computer (#365): there's no password, so the app signs the
 * browser in. This page waits for that, then goes on by itself.
 */
export function DesktopBrowserWait({ next, expired }: { next: string; expired: boolean }) {
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      try {
        const response = await fetch("/api/session", { cache: "no-store" });
        if (!stopped && response.ok) window.location.assign(next);
      } catch {
        // The app may be restarting; ask again.
      }
    };
    const timer = setInterval(check, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [next]);

  return (
    <div className="flex flex-col gap-3" role="status">
      <h1 className="font-serif text-section">从 Dossier 应用登录</h1>
      <p className="text-sm leading-[1.6] text-muted">
        {expired ? "该登录链接已使用或已过期。" : ""}Dossier 在这台电脑上的应用中运行，无需密码。要在浏览器中使用，请打开 Dossier 应用并选择{" "}
        <b className="font-medium text-ink">帮助 → 在我的浏览器中登录</b>。完成后本页会自动继续。
      </p>
    </div>
  );
}
