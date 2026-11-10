"use client";

import Link from "next/link";
import { useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toastResult } from "@/components/toast";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import type { SavedAgentSearch } from "@/lib/agent/search";
import { AGENT_MAX_SOURCE_REQUESTS_PER_DAY } from "@/lib/agent/limits";
import type { Country } from "@/lib/job-search/countries";
import type { JobSource, SearchQuery } from "@/lib/job-search/search";
import type { Scorer } from "@/lib/scoring/scorers";

import { saveAgentSettings } from "../agent/actions";
import { RecurringSearches } from "./recurring-searches";
import { SETTINGS_SECTIONS, settingsSectionHref, type SettingsSectionId } from "./sections";
import { SettingsSectionIntro } from "./settings-screen";

export type AgentSettings = {
  enabled: boolean;
  hour: number;
  minScore: number;
  maxScores: number;
  maxDrafts: number;
  autoDraft: boolean;
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MIN_SCORES = [50, 55, 60, 65, 70, 75, 80, 85, 90];
const SCORE_COUNTS = Array.from({ length: 30 }, (_, index) => index + 1);
const DRAFT_COUNTS = Array.from({ length: 11 }, (_, index) => index);
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/**
 * Shared daily schedule and AI limits, with explicit saved-search management.
 */
export function AgentSection({
  initial,
  source,
  scoring,
  countries,
  timeZone,
  onlyWhileOpen = false,
  searches,
  suggestedQuery,
}: {
  initial: AgentSettings;
  /** The source in Settings → Job search; null while job search is off. */
  source: JobSource | null;
  /** What scores the postings (Settings → Scoring), and whether it's set up. */
  scoring: { scorer: Scorer; ready: boolean };
  countries: readonly Country[];
  /** The user's time zone, which the hour is in. */
  timeZone: string;
  /** In the desktop app on this computer, where it only runs while the app is open (#325). */
  onlyWhileOpen?: boolean;
  searches: SavedAgentSearch[];
  suggestedQuery?: SearchQuery;
}) {
  const track = useTrackSave();
  const [settings, setSettings] = useState(initial);

  const change = (next: Partial<AgentSettings>) => {
    const previous = settings;
    setSettings({ ...settings, ...next });
    void track(saveAgentSettings(next)).then((result) => {
      if (!toastResult(result).ok) setSettings(previous);
    });
  };

  return (
    <>
      <SettingsSectionIntro title="求职助手">
        每天一次，它会运行所有已启用的搜索，对照你的档案为新职位评分，并把最好的保留在求职助手页面。它从不发送或投递。
      </SettingsSectionIntro>

      {source === "ARBEITSAGENTUR" ? (
        // It searches on its own, which the BA's terms forbid most clearly (#223).
        <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
          求职助手不会搜索 Bundesagentur für Arbeit。请在{" "}
          <Link href="/settings?section=jobs" className="font-medium text-warning underline underline-offset-2">
            设置 → 职位搜索
          </Link>{" "}
          中为它选择 JSearch、Adzuna 或 FreeHire。手动使用“找工作”不受影响。
        </p>
      ) : !source ? (
        <SetupNote before="求职助手使用你在 " section="jobs" after=" 中选择的来源，目前未启用。请先选择一个。" />
      ) : scoring.ready ? null : scoring.scorer === "JEV" ? (
        <SetupNote before="求职助手使用 Jev 评分，需要在 " section="scoring" after=" 中填写 TypeSafe 密钥。" />
      ) : (
        <SetupNote before="求职助手使用 " section="ai" after=" 中的 AI 服务评分，目前尚未配置。请先选择一个。" />
      )}

      <Card padding="none" className="px-7 py-4">
        <Toggle
          label="运行求职助手"
          description={
            settings.enabled
              ? `已开启。每天 ${clock(settings.hour)}（你的时区 ${timeZone}）之后运行一次，你也可以随时在求职助手页面手动运行。${
                  onlyWhileOpen ? "在本机上，仅当 Dossier 打开时运行：如果那个时间点关闭了，会在你当天打开后开始。" : ""
                }`
              : "已关闭。开启前不会搜索或评分任何内容。"
          }
          checked={settings.enabled}
          onCheckedChange={(enabled) => change({ enabled })}
        />
      </Card>

      <RecurringSearches initial={searches} suggestedQuery={suggestedQuery} source={source} countries={countries} />

      <Card padding="none" className="grid gap-x-[18px] gap-y-5 px-7 py-[26px] sm:grid-cols-2">
        <Select label="运行时间" hint={`你的时区（${timeZone}）`} value={String(settings.hour)} onChange={(event) => change({ hour: Number(event.target.value) })}>
          {HOURS.map((hour) => (
            <option key={hour} value={hour}>
              {clock(hour)}
            </option>
          ))}
        </Select>
        <Select
          label="最低分"
          hint="低于此分的职位不会进入队列。"
          value={String(settings.minScore)}
          onChange={(event) => change({ minScore: Number(event.target.value) })}
        >
          {[...new Set([...MIN_SCORES, settings.minScore])].sort((a, b) => a - b).map((score) => (
            <option key={score} value={score}>
              {score}/100
            </option>
          ))}
        </Select>
        <Select label="每次运行的评分数" value={String(settings.maxScores)} onChange={(event) => change({ maxScores: Number(event.target.value) })}>
          {SCORE_COUNTS.map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </Select>
        <Select
          label="每次运行最多草稿数"
          value={String(settings.maxDrafts)}
          disabled={!settings.autoDraft}
          hint={settings.autoDraft ? undefined : "请先开启“自动准备草稿”"}
          onChange={(event) => change({ maxDrafts: Number(event.target.value) })}
        >
          {DRAFT_COUNTS.map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </Select>
        <Toggle
          className="sm:col-span-2"
          label="自动准备草稿"
          description={
            settings.autoDraft
              ? `每次运行为最合适的新职位准备最多 ${settings.maxDrafts} 份草稿：定制简历和求职信，等待你审核。`
              : "已关闭。你可以用“准备草稿”自行选择职位。"
          }
          checked={settings.autoDraft}
          onCheckedChange={(autoDraft) => change({ autoDraft })}
        />
      </Card>

      <p className="text-meta text-muted">
        所有已启用的搜索共用一个每日计划，时区为 {timeZone}。每个搜索依次只请求第一页。任意滚动 24 小时内最多 {AGENT_MAX_SOURCE_REQUESTS_PER_DAY} 次来源请求，失败尝试也计入。整批都放得下时才会运行。在所有搜索之间，每次运行最多评分 {settings.maxScores} 个职位
        {settings.autoDraft ? `，并最多准备 ${settings.maxDrafts} 份草稿` : ""}。评分使用 设置 → 评分 中的评分器；草稿使用你的 AI 服务。两者都会收到你的档案，职位来源只会收到搜索条件。
      </p>
    </>
  );
}

/** What the agent still needs, with a link to the section that sets it up. */
function SetupNote({ before, section, after }: { before: string; section: SettingsSectionId; after: string }) {
  return (
    <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
      {before}
      <Link href={settingsSectionHref(section)} className="font-medium text-warning underline underline-offset-2">
        设置 → {SETTINGS_SECTIONS.find((entry) => entry.id === section)?.label}
      </Link>
      {after}
    </p>
  );
}
