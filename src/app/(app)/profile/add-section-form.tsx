"use client";

import { useState, type FormEvent } from "react";

import { toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ToggleChip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { CustomSectionFormat } from "@/generated/prisma/enums";
import { CUSTOM_SECTION_FORMATS, type CustomSection } from "@/lib/profile";

import { createCustomSection } from "./actions";

/** Common sections, each with the format it usually takes; picking one fills in both. */
const SUGGESTIONS: readonly { title: string; format: CustomSectionFormat }[] = [
  { title: "奖项", format: "LINES" },
  { title: "课程", format: "LINES" },
  { title: "演讲", format: "LINES" },
  { title: "领导力", format: "ENTRIES" },
  { title: "会员资格", format: "LINES" },
  { title: "兴趣爱好", format: "INLINE" },
];

/** "Add a section" (#298, #338): a name and a format, then on to its page for its items. */
export function AddSectionForm({ onAdded, onCancel }: { onAdded: (section: CustomSection) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<CustomSectionFormat>("LINES");
  const [saving, setSaving] = useState(false);
  const hint = CUSTOM_SECTION_FORMATS.find((entry) => entry.value === format)!.hint;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const result = toastResult(await createCustomSection({ title, format }));
    if (result.ok) onAdded({ id: result.data, title: title.trim(), format, items: [] });
    else setSaving(false);
  };

  return (
    <Card>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
        <Input label="版块名称" placeholder="奖项" value={title} onChange={(event) => setTitle(event.target.value)} autoFocus required maxLength={100} />
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((suggestion) => (
            <ToggleChip
              key={suggestion.title}
              selected={title === suggestion.title}
              onClick={() => {
                setTitle(suggestion.title);
                setFormat(suggestion.format);
              }}
            >
              {suggestion.title}
            </ToggleChip>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <span id="new-section-format" className="text-label font-medium">
            在简历上的呈现方式
          </span>
          <SegmentedControl aria-labelledby="new-section-format" options={CUSTOM_SECTION_FORMATS.map(({ value, label }) => ({ value, label }))} value={format} onValueChange={setFormat} />
          <p className="text-label text-muted">{hint} 之后可以更改。</p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={saving || !title.trim()}>
            添加版块
          </Button>
          <Button variant="text" onClick={onCancel}>
            取消
          </Button>
        </div>
      </form>
    </Card>
  );
}
