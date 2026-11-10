import type { Metadata } from "next";
import Link from "next/link";

import { buttonClassName } from "@/components/ui/button";
import { verifySession } from "@/lib/auth/session";
import { isAiConfigured, isAiUsable, loadAiConfig, loadAiSettingsView } from "@/lib/ai/config";
import { jobSearchView, loadJobSearchConfig } from "@/lib/job-search/config";
import { SOURCE_INFO } from "@/lib/job-search/sources";
import { loadProfileName } from "@/lib/profile-data";
import { SCORER_INFO } from "@/lib/scoring/scorers";
import { jobRetentionLabel } from "@/lib/settings";
import { loadScoringConfig, scoringView } from "@/lib/scoring/config";
import { providerOption } from "@/lib/ai/provider-options";
import { env } from "@/lib/env";
import { redirectUri } from "@/lib/google/oauth";
import { loadSettings } from "@/lib/settings-data";
import { googleClientView, googleView, requestOrigin } from "@/lib/settings-views";
import { aiChoice, choiceOf } from "@/lib/setup/ai-choices";
import { googleAddressProblem } from "@/lib/setup/google";
import { setupHref, setupStepFromParam } from "@/lib/setup-guide";

import { ProfileImport } from "../../(app)/profile/import/profile-import";
import { AiStep } from "./ai-step";
import { GoogleStep } from "./google-step";
import { JobsStep } from "./jobs-step";
import { ScoringStep } from "./scoring-step";
import { SetupFrame } from "./setup-frame";

export const metadata: Metadata = { title: "设置 Dossier" };

/** The setup guide (E21); the step is in `?step=`, else where it was left. */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  // The layout checks too; this is the check next to the data (E11-5).
  await verifySession();
  const [{ step: param, google, job }, settings] = await Promise.all([searchParams, loadSettings()]);
  const step = setupStepFromParam(param, settings.setupGuide);

  if (step === "start") {
    return (
      <SetupFrame
        step="start"
        title="欢迎使用 Dossier"
        complete
        lead={
          <>
            <p>
              几步即可就绪：选择一个 AI 来撰写简历和求职信、设置职位搜索来源、选择评分方式、连接 Gmail 和日历，以及填写个人档案。
            </p>
            <p className="mt-3">
              每一步都会说明去哪里、点击什么、把什么复制回来。你可以跳过任何一步，之后在设置中继续。
            </p>
          </>
        }
      >
        <div>
          <Link href={setupHref("ai")} className={buttonClassName("primary", "md", "hover:text-on-primary")}>
            开始 →
          </Link>
        </div>
      </SetupFrame>
    );
  }

  if (step === "done") {
    const [usable, view, jobs, scoring, connection, name] = await Promise.all([
      isAiUsable(),
      loadAiSettingsView(),
      loadJobSearchConfig(),
      loadScoringConfig(),
      googleView(),
      loadProfileName(),
    ]);
    const choice = choiceOf(view.provider, view.baseUrl);
    const rows = [
      { label: "AI", value: usable ? (choice ? aiChoice(choice).name : providerOption(view.provider).name) : null, href: "/settings?section=ai" },
      { label: "职位搜索", value: jobs.source ? SOURCE_INFO[jobs.source].name : null, href: "/settings?section=jobs" },
      { label: "评分", value: SCORER_INFO[scoring.scorer].name, href: "/settings?section=scoring" },
      { label: "Gmail 和日历", value: connection.status === "connected" ? connection.email : null, href: "/settings?section=google" },
      { label: "个人档案", value: name.trim() || null, href: "/profile" },
    ];
    return (
      <SetupFrame step="done" title="全部就绪" complete lead="你跳过的内容都在设置中，本指南也保留在那里（“关于”下）。">
        <dl className="flex max-w-[560px] flex-col rounded-card border border-line-card bg-card px-6 py-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 border-t border-line py-3 text-sm first:border-t-0">
              <dt className="font-medium">{row.label}</dt>
              <dd className="flex items-center gap-3 text-right">
                <span className={row.value ? "" : "text-muted"}>{row.value ?? "未设置"}</span>
                <Link href={row.href} className="text-meta text-muted underline underline-offset-2 hover:text-ink">
                  修改 <span className="sr-only">{row.label}</span>
                </Link>
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          {name.trim() ? (
            <Link href="/new?fresh=1" className={buttonClassName("primary", "md", "hover:text-on-primary")}>
              开始你的第一份申请
            </Link>
          ) : (
            <Link href="/profile" className={buttonClassName("primary", "md", "hover:text-on-primary")}>
              填写个人档案
            </Link>
          )}
          <Link href="/" className={buttonClassName("secondary")}>
            前往总览
          </Link>
        </div>
      </SetupFrame>
    );
  }

  if (step === "ai") {
    const [usable, view] = await Promise.all([isAiUsable(), loadAiSettingsView()]);
    const choice = choiceOf(view.provider, view.baseUrl);
    return (
      <SetupFrame
        step="ai"
        title="选择 AI"
        complete={usable}
        lead="它负责读取职位描述并撰写简历和求职信。选择你最看重的方式，向导会告诉你去哪里、点击什么、把什么复制回来。"
      >
        <AiStep
          current={{
            usable,
            name: choice ? aiChoice(choice).name : providerOption(view.provider).name,
            model: view.model,
            choice,
            fromEnv: !settings.provider && Boolean(env.DOSSIER_AI_PROVIDER),
          }}
        />
      </SetupFrame>
    );
  }

  if (step === "jobs") {
    const view = jobSearchView(await loadJobSearchConfig());
    return (
      <SetupFrame
        step="jobs"
        title="从哪里找工作"
        complete={settings.jobSource !== null || view.source !== "OFF"}
        lead="“找工作”和求职助手通过一个来源搜索适合你的职位。你也可以直接粘贴自己找到的任何职位。"
      >
        <JobsStep initial={view} />
      </SetupFrame>
    );
  }

  if (step === "scoring") {
    const view = scoringView(await loadScoringConfig());
    return (
      <SetupFrame
        step="scoring"
        title="如何评判职位"
        complete={view.scorer === "AI" || view.keyState === "set" || view.keyState === "env"}
        lead="“找工作”中的评分和求职助手会判断职位与你的档案有多匹配，让你先看到合适的。简历和求职信始终由你的 AI 撰写。"
      >
        <ScoringStep initial={view} />
      </SetupFrame>
    );
  }

  if (step === "google") {
    const [connection, client, origin] = await Promise.all([googleView(), googleClientView(), requestOrigin()]);
    const uri = redirectUri(origin);
    return (
      <SetupFrame
        step="google"
        title="Gmail 和日历"
        complete={connection.status === "connected"}
        lead="选填，也是最长的一步。连接 Google 账户后，Dossier 可以从你的 Gmail 发送申请、把雇主回复关联到申请、起草你的回复，并提供你有空的时间。需要在 Google Cloud 中操作几页，只需做一次。"
      >
        <GoogleStep
          connection={connection}
          client={client}
          redirectUri={uri}
          addressProblem={googleAddressProblem(uri)}
          outcome={typeof google === "string" ? google : null}
        />
      </SetupFrame>
    );
  }

  const [aiReady, ai, name] = await Promise.all([isAiConfigured(), loadAiConfig(), loadProfileName()]);
  return (
    <SetupFrame
      step="profile"
      title="你的个人档案"
      complete={Boolean(name.trim())}
      lead={
        name.trim()
          ? "你的档案中已经有姓名。导入简历可以补充或替换档案：看到识别结果后由你决定。"
          : "Dossier 撰写的一切都来自你的档案：职位、技能和教育经历。可以从现有简历开始，或跳过这一步自行填写。"
      }
    >
      <ProfileImport aiReady={aiReady} provider={ai.provider} initialJobId={typeof job === "string" ? job : null} keptFor={jobRetentionLabel(settings.jobRetentionHours)} inGuide />
    </SetupFrame>
  );
}
