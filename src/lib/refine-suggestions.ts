import { Tone } from "@/generated/prisma/enums";
import type { Match, Requirement } from "@/lib/application-data";

// The suggestion chips in the Refine with AI panel (E8-5), built from the
// application's match, with the prototype's chips where the match has
// nothing to offer (decided 28 September 2026: no extra AI call).

export type RefineSuggestions = { resume: string[]; letter: string[]; email: string[] };

/** Longer requirements make clumsy chips; they're left out. */
const MAX_NAME = 28;

const shortName = (name: string | null | undefined) => {
  const trimmed = name?.trim();
  return trimmed && trimmed.length <= MAX_NAME ? trimmed : null;
};

/** What to call a gap: its skill or language, or its text when that's short, e.g. "Kubernetes". */
function gapName(text: string, requirement: Requirement | undefined): string | null {
  if (requirement?.kind === "skill") return shortName(requirement.skill);
  if (requirement?.kind === "language") return shortName(requirement.language);
  const name = shortName(text);
  // "Fintech experience" reads better lower-cased mid-sentence; "AWS" doesn't change.
  return name && /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
}

export function refineSuggestions({
  match,
  requirements,
  tone,
  hasSummary,
}: {
  match: Match | null;
  /** The extracted requirements, in the same order as the match's items. */
  requirements: Requirement[];
  tone: Tone;
  /** Whether the tailored resume has a summary to shorten. */
  hasSummary: boolean;
}): RefineSuggestions {
  const items = match?.items ?? [];
  const strongest = items.find((item) => item.result === "covered" && item.skill)?.skill ?? null;
  const gap = items.flatMap((item, index) => {
    if (item.result !== "gap") return [];
    const name = gapName(item.requirement, requirements[index]);
    return name ? [name] : [];
  })[0];

  return {
    resume: [
      ...(hasSummary ? ["让简介更短"] : []),
      strongest ? `Emphasize ${strongest}` : "Emphasize leadership",
      // Something the profile lacks shows how the AI declines to invent it (APP-9).
      gap ? `Mention ${gap}` : "Mention accessibility",
    ],
    letter: [
      tone === Tone.FORMAL ? "让它更温暖" : "让它更正式",
      "更短，200 字以内",
      ...(gap ? [`换一种方式处理 ${gap} 的差距`] : []),
    ],
    email: [
      "更短，100 字以内",
      tone === Tone.FORMAL ? "让它更温暖" : "让它更正式",
      strongest ? `以 ${strongest} 开头` : "让主题更醒目",
    ],
  };
}
