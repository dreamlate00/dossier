/** The settings sections, in order (PRD §6.8). */
export const SETTINGS_SECTIONS = [
  { id: "ai", label: "AI 服务" },
  { id: "jobs", label: "职位搜索" },
  { id: "scoring", label: "评分" },
  { id: "agent", label: "求职助手" },
  { id: "documents", label: "文档" },
  { id: "google", label: "Google" },
  { id: "connector", label: "MCP 连接器" },
  { id: "data", label: "你的数据" },
  { id: "about", label: "关于" },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

/** The section in `?section=`, or AI provider when it's missing or unknown; "claude" is the MCP connector's old name (#281). */
export function settingsSectionFromParam(value: string | string[] | undefined): SettingsSectionId {
  if (value === "claude") return "connector";
  return SETTINGS_SECTIONS.find((section) => section.id === value)?.id ?? "ai";
}

export const settingsSectionHref = (id: SettingsSectionId) => `/settings?section=${id}`;
