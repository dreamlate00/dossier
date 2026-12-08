"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import { rewriteProjectBullets } from "./actions";

/**
 * The instruction lives in the browser so the candidate can change it later
 * without a settings round-trip: one prompt shared by every project, cached
 * as they type.
 */
const INSTRUCTION_KEY = "dossier:project-rewrite-instruction";
const DEFAULT_INSTRUCTION = "用要点式重写，每条以动词开头，突出你负责的部分和可量化的结果。";

type Preview = {
  bullets: string;
  reply: string;
  declined: boolean;
  unverified: string[];
};

/**
 * "AI 改写" on a project's bullets: the candidate writes an instruction, sees
 * a preview, and only adopts it into the form (NEW-1). Nothing is saved to the
 * profile until they adopt, and the form's autosave writes it after that.
 */
export function ProjectRewrite({
  projectId,
  bullets,
  onAdopt,
  aiReady,
}: {
  projectId: string;
  /** The bullets the model will rewrite, from the form's current state. */
  bullets: string;
  onAdopt: (bullets: string) => void;
  aiReady: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState(DEFAULT_INSTRUCTION);
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Read the cached instruction once on mount; save every later change.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(INSTRUCTION_KEY);
      if (saved !== null) setInstruction(saved);
    } catch {
      // Private mode or a full store: the default is still fine.
    }
    setHydrated(true);
  }, []);

  const changeInstruction = (value: string) => {
    setInstruction(value);
    if (!hydrated) return;
    try {
      window.localStorage.setItem(INSTRUCTION_KEY, value);
    } catch {
      // The prompt still works for this session.
    }
  };

  const run = async () => {
    if (!instruction.trim() || busy) return;
    setBusy(true);
    setError(null);
    setPreview(null);
    const result = await rewriteProjectBullets({ projectId, instruction: instruction.trim() });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPreview(result.data);
  };

  const adopt = () => {
    if (!preview || preview.declined || !preview.bullets.trim()) return;
    onAdopt(preview.bullets);
    setPreview(null);
    setOpen(false);
  };

  return (
    <div className="col-span-2 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="text-label font-medium text-muted underline underline-offset-2 hover:text-ink focus-visible:-outline-offset-2"
        >
          {open ? "收起 AI 改写" : "用 AI 改写要点"}
        </button>
        {!aiReady && <span className="text-meta text-muted">需要设置 AI 服务后才能使用</span>}
      </div>

      {open && (
        <div className="flex flex-col gap-3 rounded-control border border-line bg-input p-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${projectId}-instruction`} className="text-label font-medium text-ink">
              改写要求
            </label>
            <textarea
              id={`${projectId}-instruction`}
              rows={2}
              value={instruction}
              onChange={(event) => changeInstruction(event.target.value)}
              placeholder="告诉 AI 你想怎么改，例如：用 STAR 法则重写，每条以动词开头"
              className="resize-y rounded-control border border-line-field bg-card px-3 py-2 text-control leading-[1.6] focus-visible:-outline-offset-1"
            />
            <p className="text-meta text-muted">这条要求会记住，下次打开自动带出，随时可以改。</p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={run} disabled={busy || !aiReady || !instruction.trim()}>
              {busy ? "正在改写…" : "生成改写"}
            </Button>
            {preview && (
              <Button variant="text" size="sm" onClick={() => setPreview(null)}>
                重新写
              </Button>
            )}
          </div>

          {error && <p role="alert" className="text-meta text-error">{error}</p>}

          {preview && (
            <div className="flex flex-col gap-2 rounded-control border border-line-card bg-card p-3">
              <p className="text-label font-medium text-ink">改写结果</p>
              <pre className={cn("whitespace-pre-wrap font-sans text-control leading-[1.7] text-ink")}>
                {preview.bullets || "（AI 没有返回任何要点）"}
              </pre>
              {preview.unverified.length > 0 && (
                <p className="text-meta text-warning">
                  注意：档案里找不到这些内容，采纳前请核对：{preview.unverified.join("、")}
                </p>
              )}
              {preview.reply && <p className="text-meta text-muted">{preview.reply}</p>}
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={adopt} disabled={preview.declined || !preview.bullets.trim()}>
                  采纳
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setPreview(null)}>
                  放弃
                </Button>
              </div>
            </div>
          )}

          {!bullets.trim() && <p className="text-meta text-muted">先在上方写几条要点，AI 才有内容可以改写。</p>}
        </div>
      )}
    </div>
  );
}
