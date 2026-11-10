import { Tone } from "@/generated/prisma/enums";

/** Cover letter tones (NEW-6, SET-6), with the sign-off each one uses (APP-10). */
export const TONES: Record<Tone, { label: string; description: string; signOff: string }> = {
  [Tone.WARM]: { label: "温和", description: "亲切、积极。", signOff: "Warm regards," },
  [Tone.DIRECT]: { label: "直接", description: "句子简短，直入主题。", signOff: "Best," },
  [Tone.FORMAL]: { label: "正式", description: "传统、讲究。", signOff: "Kind regards," },
};
