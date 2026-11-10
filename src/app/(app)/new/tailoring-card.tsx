"use client";

import { useId } from "react";

import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { Tone } from "@/generated/prisma/enums";
import { DOCUMENTS_TO_WRITE, type DocumentsToWrite } from "@/lib/settings";
import { TONES } from "@/lib/tones";

const TONE_OPTIONS = Object.values(Tone).map((tone) => ({ value: tone, label: TONES[tone].label }));
const WRITE_LABELS: Record<DocumentsToWrite, string> = { both: "简历和求职信", resume: "简历", letter: "求职信" };
const WRITE_OPTIONS = DOCUMENTS_TO_WRITE.map((value) => ({ value, label: WRITE_LABELS[value] }));

/** "Tailoring" (E7-5, NEW-6): what to write (#367), the cover letter's tone, and a note for the AI. */
export function TailoringCard({
  write,
  tone,
  note,
  onWrite,
  onTone,
  onNote,
}: {
  write: DocumentsToWrite;
  tone: Tone;
  note: string;
  onWrite: (write: DocumentsToWrite) => void;
  onTone: (tone: Tone) => void;
  onNote: (note: string) => void;
}) {
  const writeId = useId();
  const labelId = useId();
  const descriptionId = useId();
  return (
    <Card className="flex flex-col gap-5 py-6">
      <h2 className="text-[15px] font-medium">定制</h2>
      <div className="flex flex-col gap-[9px]">
        <span id={writeId} className="text-label text-muted">
          撰写
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <SegmentedControl aria-labelledby={writeId} options={WRITE_OPTIONS} value={write} onValueChange={onWrite} />
          {write !== "both" && <span className="text-meta text-muted">另一份之后可以在申请页面中撰写。</span>}
        </div>
      </div>
      {write !== "resume" && (
      <div className="flex flex-col gap-[9px]">
        <span id={labelId} className="text-label text-muted">
          求职信语气
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <SegmentedControl
            aria-labelledby={labelId}
            aria-describedby={descriptionId}
            options={TONE_OPTIONS}
            value={tone}
            onValueChange={onTone}
          />
          <span id={descriptionId} className="text-meta text-muted">
            {TONES[tone].description}
          </span>
        </div>
      </div>
      )}
      <Textarea
        label="有什么需要我知道的？"
        hint="会作为给 AI 的补充信息随申请保留。之后可在其“职位信息”标签页中修改。"
        rows={3}
        placeholder="例如：我一月会搬到阿姆斯特丹。或者：突出我的研究经历。"
        value={note}
        onChange={(event) => onNote(event.target.value)}
      />
    </Card>
  );
}
