import type { Tone } from "@/generated/prisma/enums";
import type { Match, Unit } from "@/lib/application-data";
import { isParagraph } from "@/lib/letter-frame";
import { sameName, type ProfileData } from "@/lib/profile";
import { inEditorOrder, skillNamesIn } from "@/lib/skill-groups";
import { TONES } from "@/lib/tones";
import { isCustomUnit } from "@/lib/unit-text";

// The first message on a new application: what was tailored (E7-6, SET-5).
// Built in code from the documents, the profile and the match, never written
// by the model, so it can't describe a change that didn't happen
// (decided 28 September 2026).

export type TailoringSummary = { intro: string; list: string[]; foot: string };

const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** "A、B 和 C" */
function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]}和${names[1]}`;
  return `${names.slice(0, -1).join("、")}和${names.at(-1)}`;
}

export function tailoringSummary({
  profile,
  company,
  role,
  match,
  resume,
  letter,
  tone,
  note,
  references,
  strict,
  showChanges,
}: {
  profile: ProfileData;
  company: string;
  role: string;
  match: Match;
  resume: Unit[];
  letter: Unit[];
  tone: Tone;
  note: string;
  /** Whether the tailored resume includes references, and why not when it doesn't. */
  references: "included" | "not-asked" | "setting-off";
  strict: boolean;
  /** Settings → "Show what changed" (SET-5). */
  showChanges: boolean;
}): TailoringSummary {
  const where = company.trim() || "这份工作";
  const unit = (id: string) => resume.find((entry) => entry.id === id);
  const list: string[] = [];

  const summary = unit("summary")?.text ?? "";
  const forRole = role.trim() ? `针对${role.trim()}职位` : "针对这份工作";
  if (summary && !profile.basics.summary.trim()) list.push(`写了一篇${forRole}的简介`);
  else if (summary && !same(summary, profile.basics.summary)) list.push(`重写了你的简介，${forRole}`);

  const reworded = profile.experience.filter((entry) => {
    const tailored = unit(`experience:${entry.id}`);
    return tailored && !same(tailored.text, entry.bullets.split("\n").map((line) => line.trim()).filter(Boolean).join("\n"));
  });
  if (reworded.length > 0) {
    list.push(
      reworded.length === profile.experience.length && reworded.length > 1
        ? `重写了全部 ${reworded.length} 段工作经历，让它们更贴近${where}的要求`
        : `重写了你的${listOf(reworded.map((entry) => entry.company || entry.role))}工作经历，以贴合这份工作`,
    );
  }

  const projects = profile.projects.filter((entry) => {
    const tailored = unit(`project:${entry.id}`);
    return tailored && !same(tailored.text, entry.bullets.split("\n").map((line) => line.trim()).filter(Boolean).join("\n"));
  });
  if (projects.length > 0) {
    list.push(`重写了你的${listOf(projects.map((entry) => entry.name || "未命名"))}项目，以贴合这份工作`);
  }

  const certifications = resume.filter((entry) => entry.id.startsWith("certification:")).length;
  if (certifications > 0) list.push(`保留了你的 ${certifications} 项证书，原文未改`);
  const publications = resume.filter((entry) => entry.id.startsWith("publication:")).length;
  if (publications > 0) list.push(`保留了你的 ${publications} 项出版物，原文未改`);
  if (resume.some((entry) => isCustomUnit(entry.id))) list.push("保留了你自定义的版块，原文未改");

  const skills = skillNamesIn(unit("skills")?.text ?? "");
  const profileSkills = inEditorOrder(profile.skills).map((skill) => skill.name);
  const kept = profileSkills.filter((name) => skills.some((skill) => sameName(skill, name)));
  if (skills.length > 1 && !skills.every((skill, index) => kept[index] && sameName(skill, kept[index]))) {
    list.push(`按${where}的要求调整了技能顺序`);
  }
  const dropped = profileSkills.filter((name) => !skills.some((skill) => sameName(skill, name)));
  if (skills.length > 0 && dropped.length > 0) {
    list.push(dropped.length <= 3 ? `去掉了${listOf(dropped)}，因为这份工作用不上` : `去掉了 ${dropped.length} 项对这份工作没有帮助的技能`);
  }

  if (profile.references.length > 0 && resume.length > 0) {
    list.push(
      references === "included"
        ? "纳入了推荐人，因为职位描述要求提供"
        : references === "not-asked"
          ? "没有放推荐人，因为职位描述未要求"
          : "没有放推荐人，按设置中的选择",
    );
  }

  if (letter.some(isParagraph)) list.push(`写了一封${TONES[tone].label}的求职信`);
  const gaps = match.items.filter((item) => item.result === "gap").map((item) => `“${item.requirement}”`);
  if (gaps.length > 0) list.push(`建议准备好谈论 ${listOf(gaps)}，因为你的档案中没有${gaps.length === 1 ? "这项内容" : "这些内容"}`);
  if (note.trim()) list.push(`已参考你的备注：“${note.trim()}”`);

  const flagged = [...resume, ...letter].reduce((count, entry) => count + (entry.unverified?.length ?? 0), 0);
  if (strict && flagged > 0) {
    list.push(`标记了 ${flagged} 处需要核对（不在你的档案或职位描述中）`);
  }

  const foot = !strict
    ? "“绝不编造经历”已关闭，发送前请核对事实。"
    : flagged > 0
      ? "发送前请再核对标记的细节。"
      : "没有编造：每一行都来自你的档案。";

  return showChanges
    ? { intro: `这是我为${where}定制的内容：`, list, foot }
    : { intro: `${where}的${readyLine(resume.length > 0, letter.length > 0)}已准备好。`, list: [], foot };
}

/** "你的定制简历和求职信", or only the one written (#367). */
function readyLine(resume: boolean, letter: boolean): string {
  return `定制${[resume && "简历", letter && "求职信"].filter(Boolean).join("和") || "文档"}`;
}

/** The message as stored: intro, a bulleted list, the footnote. */
export function summaryText({ intro, list, foot }: TailoringSummary): string {
  return [intro, list.length > 0 ? list.map((line) => `- ${line}`).join("\n") : null, foot].filter(Boolean).join("\n\n");
}
