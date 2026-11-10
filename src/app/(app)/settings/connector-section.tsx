"use client";

import { useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Toggle } from "@/components/ui/toggle";
import { copyText } from "@/lib/copy-text";

import { addConnectorRedirect, disconnectApps, removeConnectorRedirect, setConnector } from "./actions";
import { SettingsSectionIntro } from "./settings-screen";

const LINK = "font-medium text-ink underline underline-offset-2";

/**
 * Settings → MCP connector (#221, #281): Dossier as a connector for Claude
 * and other MCP apps, off until it's turned on here. Then it shows the
 * address to add in an app, Claude's steps, the other apps allowed to sign
 * in, and Disconnect all apps, which signs every one of them out.
 */
export function ConnectorSection({
  initial,
  address,
  inDesktopApp = false,
}: {
  initial: { on: boolean; redirects: string[] };
  address: string;
  /** On this computer, in the desktop app: an app's approval page opens in the browser, which the app signs in (#365). */
  inDesktopApp?: boolean;
}) {
  const track = useTrackSave();
  const [on, setOn] = useState(initial.on);
  const [redirects, setRedirects] = useState(initial.redirects);
  const [draft, setDraft] = useState("");
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(address);
  const publicHttps = address.startsWith("https://");

  const turn = async (next: boolean) => {
    setOn(next);
    const result = toastResult(await track(setConnector({ on: next })));
    if (!result.ok) setOn(!next);
  };

  const copy = async () => toast((await copyText(address)) ? "地址已复制。" : "复制失败，请手动选中地址复制。");

  const addRedirect = async () => {
    const uri = draft.trim();
    if (!uri) return;
    const result = toastResult(await track(addConnectorRedirect({ uri })));
    if (!result.ok) return;
    setRedirects(result.data.redirects);
    setDraft("");
  };

  const removeRedirect = async (uri: string) => {
    const result = toastResult(await track(removeConnectorRedirect({ uri })));
    if (result.ok) setRedirects(result.data.redirects);
  };

  return (
    <>
      <SettingsSectionIntro title="MCP 连接器">
        在支持 MCP 的 AI 应用中使用 Dossier：Claude（claude.ai 网页对话、桌面版、手机版及其命令行应用），或 n8n 等其他应用。它们可以搜索职位、读取你的档案和申请，并保存它们撰写的申请与匹配评分。它们绝不会发送或删除任何内容。
      </SettingsSectionIntro>

      {inDesktopApp && (
        <p className="text-meta text-muted">
          在本机上，应用会在浏览器中请求你授权。此时在此窗口选择 帮助 → 在我的浏览器中登录，浏览器端会继续完成。
        </p>
      )}

      <Card padding="none" className="px-7 py-4">
        <Toggle
          label="允许应用连接"
          description={
            on
              ? "已开启。在你登录 Dossier 并授权后，应用可通过下方地址连接。"
              : "已关闭。连接器地址未在此服务器上开放。"
          }
          checked={on}
          onCheckedChange={(checked) => void turn(checked)}
        />
      </Card>

      {on && (
        <>
          <Card className="flex flex-col gap-4">
            <div className="flex flex-col gap-[7px]">
              <span className="text-label text-muted">在应用中添加的地址</span>
              <div className="flex flex-wrap items-center gap-3">
                <code className="min-w-0 flex-1 rounded-control border border-line-input bg-input px-3 py-2 font-mono text-[13px] [overflow-wrap:anywhere]">
                  {address}
                </code>
                <Button variant="secondary" size="sm" onClick={() => void copy()}>
                  复制
                </Button>
              </div>
            </div>
            <h3 className="text-control font-medium">在 Claude 中</h3>
            <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-pretty">
              <li>
                打开 <strong>设置 → 连接器</strong>，选择 <strong>添加自定义连接器</strong>。
              </li>
              <li>
                命名为 <strong>Dossier</strong>，粘贴地址后按 <strong>添加</strong>，再按 <strong>连接</strong>。
              </li>
              <li>
                Claude 会打开 Dossier：如有提示请登录，检查 Claude 可执行的操作，然后按 <strong>允许</strong>。
              </li>
            </ol>
            <p className="text-meta text-muted">
              在 Claude 的命令行应用中：<code className="font-mono text-label">claude mcp add --transport http dossier {address}</code>，然后用{" "}
              <code className="font-mono text-label">/mcp</code> 登录。
            </p>
            {!publicHttps && (
              <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
                {local ? "这是本地地址。" : "该地址不是 HTTPS。"}
                网页版 Claude、桌面版、手机版以及 n8n Cloud 等云端应用会从它们自己的服务器访问 Dossier，因此需要公开的 HTTPS 地址（如果 Dossier 通过其他地址访问，请设置 <code className="font-mono text-label">DOSSIER_PUBLIC_URL</code>）。运行 Dossier 的这台电脑上的 Claude 命令行应用可以使用当前地址。
              </p>
            )}
          </Card>

          <Card className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h3 className="text-control font-medium">其他应用</h3>
              <p className="text-sm text-pretty text-muted">
                在你授权后，Dossier 会把请求送回应用自己的地址。Claude 的地址已知；其他应用请在此处按应用显示的样子原样添加其地址（n8n 称之为 OAuth Redirect URL）。使用你添加的应用的人，可以通过它读取和修改你的 Dossier。
              </p>
            </div>
            {redirects.length > 0 && (
              <ul aria-label="应用的回调地址" className="flex flex-col gap-2">
                {redirects.map((uri) => (
                  <li key={uri} className="flex flex-wrap items-center gap-3">
                    <code className="min-w-0 flex-1 font-mono text-[13px] [overflow-wrap:anywhere]">{uri}</code>
                    <Button variant="text" size="sm" onClick={() => void removeRedirect(uri)}>
                      移除 <span className="sr-only">{uri}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <Input
                label="回调地址"
                className="min-w-0 flex-1"
                inputClassName="font-mono text-[13.5px]"
                placeholder="https://your-app.example/oauth/callback"
                spellCheck={false}
                autoComplete="off"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void addRedirect();
                  }
                }}
              />
              <Button variant="secondary" onClick={() => void addRedirect()}>
                添加
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col gap-3 text-sm text-pretty">
            <p>
              应用通过连接器读取的内容会发送给运营该应用的一方。对 Claude 来说就是 Anthropic，使用你的 Claude 账户，和对话中的任何内容一样：你的档案（不含联系方式）、它处理的职位与申请，以及你的搜索条件。私密备注、求职信的发件人和签名不会发送。{" "}
              <a href="https://github.com/AienTech/dossier/wiki/Connecting-Claude" target="_blank" rel="noopener noreferrer" className={LINK}>
                连接 Claude
              </a>{" "}
              有详细说明。
            </p>
            <p className="text-muted">
              如果 Dossier 没有自己的 AI 模型，“新建申请”和“找工作”中的评分会把工作交给一个新的 Claude 对话，再由它通过连接器保存回来。
            </p>
            <div>
              <Button variant="secondary" onClick={() => void track(disconnectApps({})).then(toastResult)}>
                断开所有应用
              </Button>
              <p className="mt-2 text-meta text-muted">让 Claude 及其他所有应用退出登录。修改密码或 DOSSIER_SECRET 也会如此。</p>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
