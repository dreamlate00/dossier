"use client";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import type { Details } from "./new-application";

const FIELDS: { field: Exclude<keyof Details, "title" | "deadline">; label: string; placeholder?: string }[] = [
  { field: "company", label: "公司" },
  { field: "role", label: "职位" },
  { field: "location", label: "地点", placeholder: "未提及" },
  { field: "mode", label: "工作方式", placeholder: "未提及" },
  { field: "salary", label: "薪资", placeholder: "未提及" },
];

/**
 * "The application" (E7-3, NEW-3): what the AI read from the posting, all
 * editable. What the posting doesn't say stays empty; nothing is filled in.
 */
export function DetailsCard({ details, onChange }: { details: Details; onChange: (details: Details) => void }) {
  const set = (field: keyof Details, value: string) => onChange({ ...details, [field]: value });
  return (
    <Card className="grid grid-cols-1 gap-x-[18px] gap-y-5 sm:grid-cols-2">
      <h2 tabIndex={-1} className="text-[15px] font-medium sm:col-span-2">
        这份申请
      </h2>
      <Input
        className="sm:col-span-2"
        label={
          <span className="flex justify-between gap-3">
            <span>标题</span>
            <span className="text-muted">由 AI 建议。可按需修改</span>
          </span>
        }
        inputClassName="text-base font-medium"
        value={details.title}
        onChange={(event) => set("title", event.target.value)}
      />
      {FIELDS.map(({ field, label, placeholder }) => (
        <Input key={field} label={label} placeholder={placeholder} value={details[field]} onChange={(event) => set(field, event.target.value)} />
      ))}
      <Input
        label="截止日期"
        type="date"
        value={details.deadline}
        onChange={(event) => set("deadline", event.target.value)}
        hint={details.deadline ? undefined : "无截止日期"}
      />
    </Card>
  );
}
