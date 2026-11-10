"use client";

import { FitDetails } from "@/components/fit-details";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { PostingFit } from "@/lib/fit";

/**
 * "Score it" in the new application's review (public issue 66): how well the
 * posting fits overall, as Score does in Find jobs, so the decision to go on
 * can be made before anything is written.
 */
export function ScoreCard({ fit, scoring, step, onScore }: { fit: PostingFit | null; scoring: boolean; step: string | null; onScore: () => void }) {
  return (
    <Card padding="none" className="flex flex-col gap-3 px-7 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-field font-medium">整体匹配度</h3>
          <p className="text-meta text-muted">0 到 100 的评分及理由，与“找工作”中一致，由 设置 → 评分 中的评分器给出。</p>
        </div>
        <Button variant="secondary" size="sm" aria-disabled={scoring || undefined} onClick={() => !scoring && onScore()}>
          {scoring ? "正在评分…" : fit ? "重新评分" : "评分"}
        </Button>
      </div>
      {scoring && (
        <p role="status" className="text-meta text-muted">
          {step ?? "正在开始…"}
        </p>
      )}
      {fit && !scoring && <FitDetails fit={fit} />}
    </Card>
  );
}
