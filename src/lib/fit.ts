// How well a posting fits the profile (#208, E16-2): a score from
// score-posting, with why. Shared by Find jobs and the Agent screen.

export type PostingFit = { score: number; reasons: string[]; redFlags: string[] };

/** The score's band, as the prompt defines them: "Good fit". */
export function fitBand(score: number): string {
  if (score >= 85) return "优秀匹配";
  if (score >= 70) return "良好匹配";
  if (score >= 50) return "可能匹配";
  return "匹配度低";
}
