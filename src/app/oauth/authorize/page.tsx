import type { Metadata } from "next";

import { BrandMark } from "@/components/brand-mark";
import { verifySession } from "@/lib/auth/session";

import { Consent } from "./consent";
import { checkAuthorizeRequest } from "./request";

export const metadata: Metadata = { title: "连接应用" };

/**
 * Claude, or another MCP app (#281), asks to use Dossier through the connector (#221, src/app/api/mcp).
 * Signed-out visitors sign in first: the proxy sends them to /login and back.
 */
export default async function AuthorizePage({ searchParams }: PageProps<"/oauth/authorize">) {
  await verifySession();
  const params = await searchParams;
  const checked = await checkAuthorizeRequest(params);
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-8 py-12">
      <div className="flex w-full max-w-[460px] flex-col gap-6">
        <div className="flex items-center gap-3">
          <BrandMark className="size-10" />
          <h1 className="font-serif text-[26px] font-medium tracking-[-0.01em]">
            将 {"error" in checked ? "应用" : checked.clientName} 连接到 Dossier
          </h1>
        </div>
        {"error" in checked ? (
          <p role="alert" className="rounded-control bg-danger-surface px-3 py-2 text-sm text-error">
            {checked.error}
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-3 text-sm leading-[1.6] text-pretty">
              <p>
                <strong>{checked.clientName}</strong> 想要使用你的 Dossier。允许后，它可以：
              </p>
              <ul className="list-disc pl-5 text-muted">
                <li>使用你的职位来源搜索职位，并对照你的档案为职位评分</li>
                <li>读取你的档案和申请，包括其中的简历与求职信，但不包括你的联系方式或备注</li>
                <li>把它为你撰写的申请保存为草稿，并更改其状态</li>
              </ul>
              <p className="text-muted">
                它绝不能发送申请或邮件，也不能删除任何内容。仅当你刚刚在「{" "}
                {checked.clientName}」中添加了 Dossier 时才允许：它会让你回到 <strong className="text-ink">{new URL(checked.redirectUri).host}</strong>。
                你可以随时在 设置 → MCP 连接器 中断开所有应用。
              </p>
            </div>
            <Consent
              request={{
                client_id: checked.clientId,
                redirect_uri: checked.redirectUri,
                code_challenge: checked.codeChallenge,
                code_challenge_method: one(params.code_challenge_method),
                state: checked.state,
                resource: checked.resource,
              }}
            />
          </>
        )}
      </div>
    </main>
  );
}
