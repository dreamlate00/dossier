import { formatCalendarDate, formatDate } from "@/lib/dates";

/** Location · work mode · salary · "Apply by …" · "Created …", leaving out empty parts (APP-1). */
export function metaLine(application: {
  location: string;
  mode: string;
  salary: string;
  deadline: Date | null;
  createdAt: Date;
}): string[] {
  return [
    application.location.trim(),
    application.mode.trim(),
    application.salary.trim(),
    application.deadline ? `截止 ${formatCalendarDate(application.deadline)}` : "",
    `创建于 ${formatDate(application.createdAt)}`,
  ].filter(Boolean);
}
