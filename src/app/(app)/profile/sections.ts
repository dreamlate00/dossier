import type { CustomSection } from "@/lib/profile";
import { customKey, DEFAULT_SECTION_LAYOUT, profileRows } from "@/lib/resume-sections";

/**
 * The profile's sections, in the order they start in. Each one that goes on a
 * resume is one heading there, in the resume's usual order; Basics and the
 * Facts aren't headings. Optional ones don't count towards Profile strength (#216).
 */
export const SECTIONS = [
  {
    id: "basics",
    optional: false,
    label: "基本信息",
    title: "基本信息",
    hint: "雇主如何联系你。只有你选择展示的内容才会出现在简历上。",
  },
  {
    id: "summary",
    optional: false,
    label: "简介",
    title: "简介",
    hint: "你做什么、擅长什么、在寻找什么。每份申请都会有各自的版本。",
  },
  {
    id: "experience",
    optional: false,
    label: "工作经历",
    title: "工作经历",
    hint: "添加你引以为傲的职位。粗略的要点就可以：每份申请都会有自己的润色版本。",
  },
  {
    id: "volunteering",
    optional: true,
    label: "志愿服务",
    title: "志愿服务",
    hint: "为公益或社区做的无偿工作。简历会把它与工作分开显示，且不计入工作年限。",
  },
  {
    id: "projects",
    optional: true,
    label: "项目",
    title: "项目",
    hint: "副业、开源、课程作业或论文：这些作品能展示你的能力，尤其在职位经历还不足以说明时。",
  },
  {
    id: "education",
    optional: false,
    label: "教育经历",
    title: "教育经历",
    hint: "学位和课程：任何有助于讲清你故事的内容。证书有单独的版块。",
  },
  {
    id: "certifications",
    optional: true,
    label: "证书",
    title: "证书",
    hint: "证书与执照，包括颁发机构和验证方式。它们会按你在这里设定的顺序原样出现在简历上。",
  },
  {
    id: "publications",
    optional: true,
    label: "出版物",
    title: "出版物",
    hint: "论文、文章、书籍或章节，按你的方式引用。它们会按你在这里设定的顺序逐字出现在简历上。",
  },
  {
    id: "references",
    optional: true,
    label: "推荐人",
    title: "推荐人",
    hint: "愿意为你背书的人。除非你主动加入，否则保持私密。",
  },
  {
    id: "skills",
    optional: false,
    label: "技能",
    title: "技能",
    hint: "输入一项后按回车。然后在工作经历中把它们关联到对应职位，让 AI 知道你曾在哪里使用过。",
  },
  {
    id: "languages",
    optional: true,
    label: "语言",
    title: "语言",
    hint: "你会说的语言，以及熟练程度。",
  },
  {
    id: "facts",
    optional: true,
    label: "关于我",
    title: "关于我",
    hint: "档案其他部分没有提到、但 AI 应该了解的信息。它在撰写简历和求职信时会参考这些内容，但绝不会把它们作为列表抄到简历上。",
  },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];
/** A section the user made (#298). */
export type CustomSectionId = `custom:${string}`;
export type ProfileSectionId = SectionId | CustomSectionId;
/** What the Profile page can show: a section, or the form that adds one (#338). */
export type ProfilePage = ProfileSectionId | "new";

export type NavSection = { id: ProfileSectionId; optional: boolean; label: string; title: string; hint: string };

/** The sections in the nav's order, which is also the order new resumes start with. */
export function navSections(customSections: readonly CustomSection[], order: readonly string[] = DEFAULT_SECTION_LAYOUT.order): NavSection[] {
  const custom = customSections.map(
    (section): NavSection => ({
      id: `custom:${section.id}`,
      optional: true,
      label: section.title.trim() || "未命名版块",
      title: section.title.trim() || "未命名版块",
      hint: "你创建的版块。它会按你写的内容原样出现在简历上。",
    }),
  );
  const all: readonly NavSection[] = [...SECTIONS, ...custom];
  return profileRows(order, customSections.map((section) => customKey(section.id))).flatMap((key) => all.find((section) => section.id === key) ?? []);
}

/** The section in `?section=`, or Basics when it's missing or unknown. */
export function sectionFromParam(value: string | string[] | undefined, customSections: readonly CustomSection[] = []): ProfilePage {
  if (value === "new") return "new";
  return navSections(customSections).find((section) => section.id === value)?.id ?? "basics";
}

export const sectionHref = (id: ProfilePage) => `/profile?section=${id}`;
