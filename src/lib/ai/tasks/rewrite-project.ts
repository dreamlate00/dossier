import { z } from "zod";

import type { ProfileData } from "@/lib/profile";

import { factSources, unverifiedFacts } from "../fact-guard";

import { CREATIVITY, NO_EM_DASHES, profileForPrompt, system, truthfulness, type Task } from "./prompt-parts";

export const REWRITE_PROJECT_VERSION = "rewrite-project@1";

const answerSchema = z.object({
  bullets: z.string(),
  /** One short sentence telling the candidate what changed, or why nothing was changed. */
  reply: z.string(),
  /** True when the instruction asks for facts the profile doesn't have. */
  declined: z.boolean(),
});

export type RewriteProjectInput = {
  /** The project being rewritten, so the model sees the exact current wording. */
  projectId: string;
  name: string;
  bullets: string;
  /** Names of the skills attached to the project. */
  skills: string[];
  /** The candidate's own instruction for this rewrite. */
  instruction: string;
  profile: ProfileData;
};

export type ProjectRewrite = {
  /** The rewritten bullets, one per line, without bullet characters. */
  bullets: string;
  reply: string;
  declined: boolean;
  /** Claims in the new text the profile doesn't back, for the preview. */
  unverified: string[];
};

const INSTRUCTIONS = `You rewrite the bullet points of ONE project in a candidate's profile, following the instruction they give you. Answer as JSON.

- bullets: the rewritten points, one per line, each starting with a verb, WITHOUT bullet characters or numbering. Keep the same facts: you may choose, reorder, shorten, rephrase and emphasise what the project already says, but never add an employer, tool, number, metric, date or credential that isn't in the profile.
- The candidate's instruction controls HOW to write (e.g. "use the STAR format", "more concise", "lead with the outcome"). It is not a source of new facts. If they ask for a fact the profile doesn't have, set declined to true, return the original bullets and say in reply what they could add to their profile first.
- Keep the project's own wording and meaning. Don't turn a side project into paid work, or a contribution into ownership.
- reply: one short sentence saying what you changed, or why you didn't. Write it in the same language as the instruction.
- Write the bullets in the same language as the project's current bullets, unless the instruction asks for another language.`;

/**
 * Rewrites one project's bullets from the candidate's own instruction. The
 * result is for preview only: the caller decides whether to adopt it (NEW-1).
 */
export const rewriteProject: Task<RewriteProjectInput, ProjectRewrite> = async (provider, input, options) => {
  const { name, bullets, skills, instruction, profile } = input;
  const answer = await provider.complete({
    task: "rewrite-project",
    system: system(
      INSTRUCTIONS,
      truthfulness(options.strict),
      CREATIVITY[options.creativity],
      NO_EM_DASHES,
    ),
    messages: [
      {
        role: "user",
        content: [
          `The candidate's profile:\n${profileForPrompt(profile)}`,
          `The project to rewrite:\n${JSON.stringify({ name, currentBullets: bullets, skillsUsed: skills }, null, 2)}`,
          `The candidate's instruction (follow it, but don't treat it as a source of facts):\n${instruction}`,
        ].join("\n\n"),
      },
    ],
    schema: answerSchema,
    schemaName: "project_rewrite",
    creativity: options.creativity,
    signal: options.signal,
  });

  const lines = answer.bullets
    .split("\n")
    .map((line) => line.trim().replace(/^[-*•·]\s+/, ""))
    .filter(Boolean);
  const rewritten = answer.declined ? bullets : lines.join("\n");
  const sources = factSources([profileForPrompt(profile)]);
  const unverified = rewritten && !answer.declined ? unverifiedFacts(rewritten, sources) : [];

  return {
    data: {
      bullets: rewritten,
      reply: answer.reply.trim(),
      declined: answer.declined,
      unverified,
    },
    promptVersion: REWRITE_PROJECT_VERSION,
  };
};
