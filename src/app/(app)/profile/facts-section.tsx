"use client";

import { FactList } from "@/components/fact-list";
import type { ProfileData } from "@/lib/profile";

import type { UpdateProfile } from "./skills-section";

/**
 * Facts about me (PRO-14): things only the user can say, such as why they're
 * changing careers or when they can start. Given to the AI with the profile.
 */
export function FactsSection({ profile, update }: { profile: ProfileData; update: UpdateProfile }) {
  return (
    <FactList
      applicationId={null}
      facts={profile.facts}
      setFacts={(change) => update((current) => ({ ...current, facts: change(current.facts) }))}
      placeholder="例如：我正在从教学转向用户体验研究。或者：我有欧盟工作许可，3 月可以入职。"
    />
  );
}
