"use client";

import Link from "next/link";
import { useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toggle } from "@/components/ui/toggle";
import { UPGRADE_GUIDE_URL, type Release } from "@/lib/releases";

import { chooseUsagePing } from "../actions";
import { USAGE_PING_PRIVACY_URL } from "../usage-ping-dialog";
import { checkUpdates, updateSettings } from "./actions";
import { SettingsSectionIntro } from "./settings-screen";

export type AboutFacts = { label: string; value: string }[];

/** The update check as the server sees it. */
export type UpdatesView = {
  /** "Check for updates daily". */
  daily: boolean;
  /** A newer release than this one, if a check has found one. */
  available: Release | null;
};

/** The usage ping as the server sees it (#172). */
export type UsagePingView = {
  host: string;
  /** Whether it's wanted; null until someone answers. */
  choice: "on" | "off" | null;
  /** Who decided: DOSSIER_TELEMETRY, or an answer in the app. */
  source: "env" | "app" | null;
  /** The install ID it sends, once the first ping has made one. */
  id: string | null;
  /** Development servers never send it. */
  production: boolean;
};

type Check = { status: "idle" } | { status: "checking" } | { status: "latest" } | ({ status: "newer" } & Release) | { status: "unknown" };

const LINK = "font-medium text-ink underline underline-offset-2";

/**
 * Settings → About (E10-9, SET-12): facts about this install, and the update
 * check: daily while it's on, and whenever asked.
 */
export function AboutSection({ facts, usagePing, updates }: { facts: AboutFacts; usagePing: UsagePingView; updates: UpdatesView }) {
  const [check, setCheck] = useState<Check>(updates.available ? { status: "newer", ...updates.available } : { status: "idle" });
  const [daily, setDaily] = useState(updates.daily);
  const [pinging, setPinging] = useState(usagePing.choice === "on");
  const [answered, setAnswered] = useState(usagePing.choice !== null);
  const track = useTrackSave();

  // Withdrawing is as easy as agreeing (GDPR Art. 7(3)); a no forgets the install ID.
  const switchPing = (on: boolean) => {
    const before = { pinging, answered };
    setPinging(on);
    setAnswered(true);
    void track(chooseUsagePing({ send: on })).then((result) => {
      if (!result.ok) {
        setPinging(before.pinging);
        setAnswered(before.answered);
        toast(result.error);
      }
    });
  };
  const fromEnv = usagePing.source === "env";
  const pingDescription = !usagePing.production
    ? "开发服务器从不发送。"
    : fromEnv
      ? `由服务器上的 DOSSIER_TELEMETRY=${usagePing.choice} 设置，设置期间以此为准。请在那里修改。`
      : pinging
        ? `已开启。Dossier 每个使用日会向 ${usagePing.host} 发送一次${usagePing.id ? `本安装的 ID（${usagePing.id}）` : "本安装的 ID（在首次发送时生成）"}和版本号。仅此而已。`
        : answered
          ? "已关闭。不会发送任何内容，本安装的 ID 會被遗忘。"
          : "尚未回答，因此不会发送任何内容。";

  const run = async () => {
    setCheck({ status: "checking" });
    const result = await checkUpdates({});
    setCheck(result.ok ? result.data : { status: "unknown" });
  };

  const switchDaily = (on: boolean) => {
    setDaily(on);
    void track(updateSettings({ updateCheck: on })).then((result) => {
      if (!result.ok) {
        setDaily(!on);
        toast(result.error);
      }
    });
  };

  return (
    <>
      <SettingsSectionIntro title="关于此安装">免费且开源。无需账户，无订阅。</SettingsSectionIntro>
      <Card padding="none" className="px-7 py-2">
        <dl>
          {facts.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-4 border-t border-line py-3.5 text-sm first:border-t-0">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-mono text-[13px] [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card padding="none" className="flex flex-wrap items-center justify-between gap-3 px-7 py-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">设置向导</span>
          <span className="text-meta text-muted">逐步介绍 AI、职位搜索、评分、Gmail 和日历，以及你的档案。</span>
        </div>
        <Link href="/welcome?step=start" className={buttonClassName("secondary", "sm")}>
          打开设置向导
        </Link>
      </Card>
      <Card padding="none" className="px-7 py-4">
        <Toggle
          label="发送每日使用情况统计"
          description={pingDescription}
          checked={usagePing.production && (fromEnv ? usagePing.choice === "on" : pinging)}
          disabled={!usagePing.production || fromEnv}
          onCheckedChange={switchPing}
        />
      </Card>
      <Card padding="none" className="px-7 py-4">
        <Toggle
          label="每日检查更新"
          description={
            daily
              ? "Dossier 每个使用日会向 GitHub 查询最新版本；有新版本时，侧边栏会提示。"
              : "已关闭。只有你点击“检查更新”时才会检查。"
          }
          checked={daily}
          onCheckedChange={switchDaily}
        />
      </Card>
      <div className="flex flex-wrap items-center gap-3.5">
        <Button variant="secondary" aria-disabled={check.status === "checking" || undefined} onClick={() => check.status !== "checking" && void run()}>
          {check.status === "checking" ? "正在检查…" : "检查更新"}
        </Button>
        <p role="status" className="text-control text-muted">
          {check.status === "latest" && "你已是最新版本。"}
          {check.status === "unknown" && "暂时无法检查更新。"}
          {check.status === "newer" && (
            <>
              版本 {check.version} 已发布。{" "}
              <a href={check.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                查看更新内容{" "}
                <span className="sr-only">（在新标签页打开）</span>
              </a>
              {" · "}
              <a href={UPGRADE_GUIDE_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
                如何更新{" "}
                <span className="sr-only">（在新标签页打开）</span>
              </a>
            </>
          )}
        </p>
      </div>
      <p className="text-meta text-muted">检查更新会向 GitHub 查询最新版本，无论每日检查还是手动点击，都不会发送任何关于你或此安装的信息。</p>
      <p className="text-meta text-muted">
        使用情况统计只在你同意后发送。它告诉 Dossier 项目维护者（在项目自己的服务器上）有多少安装在使用、使用频率如何。ID 是随机的，不包含你的任何信息；保留的数据一年后删除。若想提前删除本安装已保留的记录，请记下其 ID、关闭统计，并把 ID 发送到{" "}
        <a href="mailto:dossier.app@pm.me" className={LINK}>
          dossier.app@pm.me
        </a>
        ；删除后你会收到确认。{" "}
        <a href={USAGE_PING_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
          更多隐私说明 <span className="sr-only">（在新标签页打开）</span>
        </a>
      </p>
    </>
  );
}
