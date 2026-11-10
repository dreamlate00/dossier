"use client";

import { useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toastResult } from "@/components/toast";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Toggle } from "@/components/ui/toggle";
import type { Creativity } from "@/generated/prisma/enums";

import { updateSettings } from "./actions";

type Behaviour = { creativity: Creativity; strict: boolean; showDiff: boolean };

const CREATIVITY_OPTIONS: { value: Creativity; label: string }[] = [
  { value: "FAITHFUL", label: "忠实" },
  { value: "BALANCED", label: "均衡" },
  { value: "EXPRESSIVE", label: "灵活" },
];

/**
 * How the AI writes (E10-2, SET-3 to SET-5), below the provider form. Each
 * control saves as it changes.
 */
export function AiBehaviour({ initial }: { initial: Behaviour }) {
  const track = useTrackSave();
  const [behaviour, setBehaviour] = useState(initial);

  const change = (next: Partial<Behaviour>) => {
    const previous = behaviour;
    setBehaviour({ ...behaviour, ...next });
    void track(updateSettings(next)).then((result) => {
      if (!toastResult(result).ok) setBehaviour(previous);
    });
  };

  return (
    <Card padding="none" className="flex flex-col px-7 pt-1.5 pb-2.5">
      <div className="flex flex-wrap items-center gap-5 py-4">
        <div className="flex min-w-[220px] flex-1 flex-col gap-[3px]">
          <span id="creativity-label" className="text-field">
            创造力
          </span>
          <p id="creativity-description" className="text-meta text-muted">
            越低，草稿越贴近你自己的措辞；越高，措辞上更自由，但绝不会篡改事实。
          </p>
        </div>
        <SegmentedControl
          aria-labelledby="creativity-label"
          aria-describedby="creativity-description"
          size="sm"
          options={CREATIVITY_OPTIONS}
          value={behaviour.creativity}
          onValueChange={(creativity) => change({ creativity })}
        />
      </div>
      <div className="flex flex-col gap-2 border-t border-line py-4">
        <Toggle
          label="绝不编造经历"
          description="草稿只能使用你档案中的事实。如果职位要求你并不具备的内容，我会如实说明，而不是编造。"
          checked={behaviour.strict}
          onCheckedChange={(strict) => change({ strict })}
        />
        {!behaviour.strict && (
          <p role="status" className="rounded-control bg-warning-surface px-3 py-2 text-meta text-warning">
            注意：草稿现在可能超出你的档案范围。发送前请仔细检查。
          </p>
        )}
      </div>
      <Toggle
        className="border-t border-line py-4"
        label="显示改动内容"
        description="每份草稿之后，列出相对于基础简历定制了哪些内容。"
        checked={behaviour.showDiff}
        onCheckedChange={(showDiff) => change({ showDiff })}
      />
    </Card>
  );
}
