import { ApplicationStatus, FunnelStage } from "@/generated/prisma/enums";

// The status model (PRD §8). Every status change goes through `advance`, so
// the funnel figures stay consistent however the change was made.

export type StatusGroup = "in-progress" | "closed";

export type StatusInfo = {
  value: ApplicationStatus;
  label: string;
  /** CSS colour for dots and bars. */
  color: string;
  group: StatusGroup;
  /** The encouraging toast shown after moving an application here (APP-2). */
  toast: string;
};

/** All statuses, in board and menu order. */
export const STATUSES: readonly StatusInfo[] = [
  { value: ApplicationStatus.DRAFT, label: "草稿", color: "var(--color-status-draft)", group: "in-progress", toast: "已移回草稿。" },
  { value: ApplicationStatus.SENT, label: "已投递", color: "var(--color-status-sent)", group: "in-progress", toast: "已标记为已投递。祝你好运！" },
  { value: ApplicationStatus.SCREENING, label: "筛选中", color: "var(--color-status-screening)", group: "in-progress", toast: "进入筛选阶段，对方正在查看。" },
  { value: ApplicationStatus.INTERVIEW, label: "面试", color: "var(--color-status-interview)", group: "in-progress", toast: "拿到面试了！你可以的。" },
  { value: ApplicationStatus.OFFER, label: "录用", color: "var(--color-status-offer)", group: "in-progress", toast: "收到录用通知，恭喜！" },
  { value: ApplicationStatus.ACCEPTED, label: "已接受", color: "var(--color-status-accepted)", group: "closed", toast: "已接受，太棒了！" },
  { value: ApplicationStatus.REJECTED, label: "已拒绝", color: "var(--color-status-rejected)", group: "closed", toast: "很遗憾，这次没能成。继续下一个。" },
  { value: ApplicationStatus.DECLINED, label: "已回绝", color: "var(--color-status-declined)", group: "closed", toast: "已回绝。你做出了合适的选择。" },
];

export function statusInfo(status: ApplicationStatus): StatusInfo {
  const info = STATUSES.find((entry) => entry.value === status);
  if (!info) throw new Error(`Unknown status: ${status}`);
  return info;
}

export function isInProgress(status: ApplicationStatus): boolean {
  return statusInfo(status).group === "in-progress";
}

/** The funnel's stages, in order (DSH-2). */
export const FUNNEL_STAGES: readonly FunnelStage[] = [
  FunnelStage.SENT,
  FunnelStage.SCREENING,
  FunnelStage.INTERVIEW,
  FunnelStage.OFFER,
  FunnelStage.ACCEPTED,
];

function stageRank(stage: FunnelStage | null): number {
  return stage === null ? -1 : FUNNEL_STAGES.indexOf(stage);
}

function higherStage(a: FunnelStage | null, b: FunnelStage): FunnelStage {
  return stageRank(a) >= stageRank(b) ? a! : b;
}

/** "Heard back": the employer responded, so the furthest stage is Screening or later. */
export function heardBack(application: { furthestStage: FunnelStage | null }): boolean {
  return stageRank(application.furthestStage) >= stageRank(FunnelStage.SCREENING);
}

/** The status fields of an application. */
export type StatusFields = {
  status: ApplicationStatus;
  furthestStage: FunnelStage | null;
  sentAt: Date | null;
};

export type StatusChange = {
  /** The application's new status fields. */
  update: StatusFields;
  /** The StatusEvent to record, including what's needed to undo it. */
  event: {
    from: ApplicationStatus;
    to: ApplicationStatus;
    at: Date;
    previousFurthestStage: FunnelStage | null;
    previousSentAt: Date | null;
  };
};

/**
 * Moves an application to `to`. Any status can move to any other, but the
 * furthest stage never goes down, so an application rejected after screening
 * still counts toward Screening (DSH-3).
 *
 * Moving to anything but Draft or Declined means the application was sent:
 * it sets `sentAt` if it's empty and raises the furthest stage to at least
 * Sent. Draft → Declined leaves both alone, so a draft the user chose not to
 * send stays out of the funnel (decision in #26).
 *
 * Returns null when `to` is the current status: nothing to record.
 */
export function advance(application: StatusFields, to: ApplicationStatus, now: Date): StatusChange | null {
  if (application.status === to) return null;

  let { furthestStage, sentAt } = application;
  if (to !== ApplicationStatus.DRAFT && to !== ApplicationStatus.DECLINED) {
    sentAt ??= now;
    furthestStage = higherStage(furthestStage, FunnelStage.SENT);
  }
  if ((FUNNEL_STAGES as readonly string[]).includes(to)) {
    furthestStage = higherStage(furthestStage, to as FunnelStage);
  }

  return {
    update: { status: to, furthestStage, sentAt },
    event: {
      from: application.status,
      to,
      at: now,
      previousFurthestStage: application.furthestStage,
      previousSentAt: application.sentAt,
    },
  };
}

/** The status fields to restore when a status change is undone. */
export function undoChange(event: {
  from: ApplicationStatus;
  previousFurthestStage: FunnelStage | null;
  previousSentAt: Date | null;
}): StatusFields {
  return {
    status: event.from,
    furthestStage: event.previousFurthestStage,
    sentAt: event.previousSentAt,
  };
}
