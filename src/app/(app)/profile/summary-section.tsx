"use client";

import { useTrackSave } from "@/components/save-tracker";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useAutosave } from "@/hooks/use-autosave";
import type { Basics } from "@/lib/profile";

import { saveBasics } from "./actions";

/** The Summary section: a field of the basics, on a page of its own because it's a heading on a resume. Autosaved as you type. */
export function SummarySection({ basics, onChange }: { basics: Basics; onChange: (basics: Basics) => void }) {
  const track = useTrackSave();
  const { flush } = useAutosave(basics, (value) => track(saveBasics(value)));

  return (
    <Card>
      <Textarea
        label="关于你的几句话"
        placeholder="你做什么、擅长什么、在寻找什么。"
        rows={6}
        value={basics.summary}
        onChange={(event) => onChange({ ...basics, summary: event.target.value })}
        onBlur={flush}
      />
    </Card>
  );
}
