import { ApplicationStatus, FunnelStage } from "@/generated/prisma/enums";
import { daysBetween, formatDateTime, formatDay, formatShortCalendarDate, formatTime } from "@/lib/dates";
import { FUNNEL_STAGES, STATUSES } from "@/lib/status";

// Every dashboard figure (E9-6, PRD §6.7 and §8), worked out on the server
// from the applications, so the dashboard only draws them.

/** What the dashboard needs to know about an application. */
export type DashboardApplication = {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  furthestStage: FunnelStage | null;
  archived: boolean;
  /** Calendar date at UTC midnight. */
  deadline: Date | null;
  /** When its status last changed; null when it never did. */
  lastStatusChange: Date | null;
  sentAt: Date | null;
  /** The next interview, while in Interview (E9-9). */
  nextInterviewAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Where an application that went no further than a stage is now: still
 * open, rejected, declined, or archived while it was still open.
 */
export type FunnelOutcome = "open" | "rejected" | "declined" | "archived";
/** The outcomes, in the order the funnel draws them. */
export const FUNNEL_OUTCOMES: readonly FunnelOutcome[] = ["open", "rejected", "declined", "archived"];

export type FunnelStep = {
  stage: FunnelStage;
  count: number;
  /** Percent of the previous stage, rounded; null for Sent or when the previous stage is empty. */
  conversion: number | null;
  /**
   * The applications that got this far and no further, by outcome. Accepted
   * is the end of the funnel, so it has none: they all count as accepted.
   */
  stopped: Record<FunnelOutcome, number>;
};

export type AttentionItem = {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  reason: string;
  action: "Review" | "Finish" | "Open" | "Answer";
  /** Where the item links to, when not the application's first tab. */
  tab?: "conversation";
  /** An interview today or tomorrow (E9-9). */
  soon?: boolean;
};

/** One week of the activity chart (E9-8): applications started and sent in it. */
export type WeekActivity = {
  /** The Monday the week starts on, in the server's time zone. */
  start: Date;
  created: number;
  sent: number;
};

/** The dashboard's time filter (E9-8, DSH-7). */
export const DASHBOARD_PERIODS = [
  { value: "30d", label: "近 30 天", days: 30 },
  { value: "90d", label: "近 90 天", days: 90 },
  { value: "all", label: "全部时间", days: null },
] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number]["value"];

/** "30d" from `?period=`, or null for anything else. */
export function periodFromParam(value: unknown): DashboardPeriod | null {
  return DASHBOARD_PERIODS.find((period) => period.value === value)?.value ?? null;
}

/** The activity chart shows at most a year of weeks. */
const MAX_WEEKS = 52;

export type DashboardFigures = {
  /** Every application, whatever the period: none at all means the welcome. */
  total: number;
  /** How many applications are in each status now, all eight. */
  byStatus: Record<ApplicationStatus, number>;
  /**
   * Sent → Accepted by the furthest stage reached, so closed applications
   * count where they got to (DSH-3), and how the ones that stopped ended.
   */
  funnel: FunnelStep[];
  sent: number;
  heardBack: number;
  /** Heard back ÷ sent, rounded; null before anything was sent. */
  heardBackPercent: number | null;
  reachedInterview: number;
  /** "Worth a look" (DSH-5), in priority order; always about now, whatever the period. */
  attention: AttentionItem[];
  /** The period's applications by the week they were started and sent, oldest first. */
  weeks: WeekActivity[];
};

/** A Sent or Screening application quiet for this many days deserves a follow-up, unless the settings say otherwise (E9-9). */
export const DEFAULT_QUIET_DAYS = 7;
/** The choices for that threshold. */
export const QUIET_DAYS_CHOICES = [3, 5, 7, 10, 14, 21, 30] as const;

export type DashboardOptions = {
  period?: DashboardPeriod;
  /** Days without news before "Worth a look" suggests a follow-up. */
  quietDays?: number;
  /** Per application, replies from Gmail waiting for an answer (E15-3). */
  replies?: ReadonlyMap<string, { count: number; summary: string }>;
  /** The user's time zone, for interview dates; the server's when not given. */
  timeZone?: string;
};

const DAY_MS = 86_400_000;
const rank = (stage: FunnelStage | null) => (stage === null ? -1 : FUNNEL_STAGES.indexOf(stage));

/** A closed status says how it ended; an open one archived means it was let go (decided 16 October 2026). */
function outcome({ status, archived }: DashboardApplication): FunnelOutcome {
  if (status === ApplicationStatus.REJECTED) return "rejected";
  if (status === ApplicationStatus.DECLINED) return "declined";
  return archived ? "archived" : "open";
}

/**
 * Counts and the "Worth a look" list (decided 28 September 2026): archived
 * applications count in the funnel and the status breakdown, but aren't
 * worth a look. With a period (E9-8, decided 29 September 2026), the funnel
 * and the breakdown count the applications created in it.
 */
export function dashboardFigures(
  all: readonly DashboardApplication[],
  now = new Date(),
  { period = "all", quietDays = DEFAULT_QUIET_DAYS, timeZone, replies }: DashboardOptions = {},
): DashboardFigures {
  const days = DASHBOARD_PERIODS.find((entry) => entry.value === period)?.days ?? null;
  const since = days === null ? null : now.getTime() - days * DAY_MS;
  const applications = since === null ? all : all.filter((application) => application.createdAt.getTime() >= since);

  const byStatus = Object.fromEntries(STATUSES.map(({ value }) => [value, 0])) as Record<ApplicationStatus, number>;
  for (const application of applications) byStatus[application.status] += 1;

  const reached = (stage: FunnelStage) => applications.filter((application) => rank(application.furthestStage) >= rank(stage)).length;
  const funnel = FUNNEL_STAGES.map((stage, index): FunnelStep => {
    const count = reached(stage);
    const previous = index > 0 ? reached(FUNNEL_STAGES[index - 1]) : 0;
    const stopped = Object.fromEntries(FUNNEL_OUTCOMES.map((key) => [key, 0])) as Record<FunnelOutcome, number>;
    if (index < FUNNEL_STAGES.length - 1) {
      for (const application of applications) if (application.furthestStage === stage) stopped[outcome(application)] += 1;
    }
    return { stage, count, conversion: index > 0 && previous > 0 ? Math.round((count / previous) * 100) : null, stopped };
  });
  const sent = reached(FunnelStage.SENT);
  const heardBack = reached(FunnelStage.SCREENING);

  return {
    total: all.length,
    byStatus,
    funnel,
    sent,
    heardBack,
    heardBackPercent: sent > 0 ? Math.round((heardBack / sent) * 100) : null,
    reachedInterview: reached(FunnelStage.INTERVIEW),
    attention: worthALook(all.filter((application) => !application.archived), now, { quietDays, timeZone, replies }),
    weeks: weeklyActivity(applications, now, since),
  };
}

/** The Monday of a date's week, at midnight in the server's time zone. */
function weekStart(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/**
 * The period's applications (the same ones the funnel counts) by the week
 * they were created and the week they were sent, from the week the period
 * starts (or the first application's, for all time) to this one, at most a
 * year.
 */
function weeklyActivity(applications: readonly DashboardApplication[], now: Date, since: number | null): WeekActivity[] {
  if (applications.length === 0) return [];
  const first = since ?? Math.min(...applications.map((application) => application.createdAt.getTime()));
  const weeks: WeekActivity[] = [];
  for (let start = weekStart(new Date(first)); start <= now; start = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7)) {
    weeks.push({ start, created: 0, sent: 0 });
  }
  const recent = weeks.slice(-MAX_WEEKS);
  const indexOf = (date: Date) => recent.findIndex((week, index) => date >= week.start && (index === recent.length - 1 || date < recent[index + 1].start));
  for (const application of applications) {
    const created = indexOf(application.createdAt);
    if (created >= 0) recent[created].created += 1;
    const sent = application.sentAt ? indexOf(application.sentAt) : -1;
    if (sent >= 0) recent[sent].sent += 1;
  }
  return recent;
}

/**
 * DSH-5, in this order: interviews today or tomorrow (E9-9); offers awaiting
 * a decision; drafts, soonest deadline first; Sent or Screening with no news
 * for `quietDays` or more, longest silence first; then the other interviews:
 * upcoming by date, then the ones whose date has passed, then those without
 * a date.
 */
function worthALook(
  applications: readonly DashboardApplication[],
  now: Date,
  { quietDays, timeZone, replies }: { quietDays: number; timeZone?: string; replies?: DashboardOptions["replies"] },
): AttentionItem[] {
  const item = (application: DashboardApplication, reason: string, action: AttentionItem["action"]): AttentionItem => ({
    id: application.id,
    company: application.company,
    role: application.role,
    status: application.status,
    reason,
    action,
  });
  const latestFirst = (a: DashboardApplication, b: DashboardApplication) => b.updatedAt.getTime() - a.updatedAt.getTime();
  const inStatus = (status: ApplicationStatus) => applications.filter((application) => application.status === status);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const silence = (application: DashboardApplication) =>
    Math.floor((now.getTime() - (application.lastStatusChange ?? application.sentAt ?? application.updatedAt).getTime()) / DAY_MS);

  const offers = inStatus(ApplicationStatus.OFFER)
    .sort(latestFirst)
    .map((application) => item(application, "有录用通知等待你决定。", "Review"));

  const drafts = inStatus(ApplicationStatus.DRAFT)
    .sort((a, b) => (a.deadline?.getTime() ?? Infinity) - (b.deadline?.getTime() ?? Infinity) || latestFirst(a, b))
    .map((application) => {
      const { deadline } = application;
      if (!deadline) return item(application, "还是草稿。准备好了就继续。", "Finish");
      const date = formatShortCalendarDate(deadline, now);
      return item(
        application,
        deadline.getTime() < today ? `还是草稿，截止日期是${date}。` : `还是草稿，申请将于${date}截止。`,
        "Finish",
      );
    });

  const quiet = applications
    .filter(
      (application) =>
        (application.status === ApplicationStatus.SENT || application.status === ApplicationStatus.SCREENING) &&
        silence(application) >= quietDays,
    )
    .sort((a, b) => silence(b) - silence(a))
    .map((application) =>
      item(application, `已经 ${silence(application)} 天没有消息了。发一封简短友好的跟进邮件也许有帮助。`, "Open"),
    );

  // Interviews by their date (E9-9, decided 29 September 2026).
  const interviewing = inStatus(ApplicationStatus.INTERVIEW);
  const at = (application: DashboardApplication) => application.nextInterviewAt!.getTime();
  const upcoming = interviewing
    .filter((application) => application.nextInterviewAt && at(application) >= now.getTime())
    .sort((a, b) => at(a) - at(b))
    .map((application) => {
      const date = application.nextInterviewAt!;
      const days = daysBetween(now, date, timeZone);
      const time = formatTime(date, timeZone);
      const when = days === 0 ? `今天 ${time}` : days === 1 ? `明天 ${time}` : `${formatDateTime(date, timeZone, now)}`;
      return { ...item(application, `面试在${when}。不妨先重读一下你的定制求职信。`, "Open"), soon: days <= 1 };
    });
  const past = interviewing
    .filter((application) => application.nextInterviewAt && at(application) < now.getTime())
    .sort((a, b) => at(b) - at(a))
    .map((application) => {
      const date = application.nextInterviewAt!;
      const when = daysBetween(date, now, timeZone) === 0 ? "今天早些时候" : `${formatDay(date, timeZone, now)}`;
      return item(application, `你的面试在${when}。结果如何？推进状态，或添加下一轮的时间。`, "Open");
    });
  const undated = interviewing
    .filter((application) => !application.nextInterviewAt)
    .sort(latestFirst)
    .map((application) => item(application, "你正在面试。添加下一次面试的时间，它就会显示在这里。", "Open"));

  // Replies waiting for an answer come first, in place of the application's other item (E15-3).
  const answering = applications.flatMap((application) => {
    const waiting = replies?.get(application.id);
    if (!waiting) return [];
    const reason = waiting.count === 1 ? `有 1 条回复等待处理：${waiting.summary}` : `有 ${waiting.count} 条回复等待处理。${waiting.summary}`;
    return [{ ...item(application, reason, "Answer"), tab: "conversation" as const }];
  });
  const answered = new Set(answering.map((entry) => entry.id));
  const soon = upcoming.filter((entry) => entry.soon);
  const later = upcoming.filter((entry) => !entry.soon);
  return [...answering, ...[...soon, ...offers, ...drafts, ...quiet, ...later, ...past, ...undated].filter((entry) => !answered.has(entry.id))];
}
