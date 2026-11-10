"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Toggle } from "@/components/ui/toggle";
import { agentSearchInputSchema, MAX_AGENT_SEARCHES, type SavedAgentSearch } from "@/lib/agent/search";
import type { Country } from "@/lib/job-search/countries";
import { EMPTY_QUERY, searchHref, type JobSource, type SearchQuery } from "@/lib/job-search/search";

import { deleteRecurringSearch, moveRecurringSearch, saveRecurringSearch, setRecurringSearchEnabled } from "../agent/actions";
import { RemoteOnlyField, SearchFields } from "../jobs/search-fields";

export function RecurringSearches({ initial, suggestedQuery, source, countries }: {
  initial: SavedAgentSearch[];
  suggestedQuery?: SearchQuery;
  source: JobSource | null;
  countries: readonly Country[];
}) {
  const router = useRouter();
  const track = useTrackSave();
  const [searches, setSearches] = useState(initial);
  const [received, setReceived] = useState(initial);
  const [editing, setEditing] = useState<SavedAgentSearch | "new" | null>(null);
  const [deleting, setDeleting] = useState<SavedAgentSearch | null>(null);
  const [pending, startTransition] = useTransition();

  // Adopt a new server snapshot once, not on local renders after mutations.
  // The editor's keyed draft remains mounted so refreshes do not erase typing.
  if (received !== initial) {
    setReceived(initial);
    setSearches(initial);
  }
  const controlName = (search: SavedAgentSearch, index: number) => searches.filter((row) => row.name === search.name).length > 1
    ? `${search.name} (search ${index + 1})`
    : search.name;

  const update = (saved: SavedAgentSearch) => {
    setSearches((rows) => rows.some((row) => row.id === saved.id) ? rows.map((row) => row.id === saved.id ? saved : row) : [...rows, saved]);
    router.refresh();
  };
  const toggle = (search: SavedAgentSearch, enabled: boolean) => startTransition(async () => {
    const result = toastResult(await track(setRecurringSearchEnabled({ id: search.id, enabled })));
    if (result.ok) update(result.data);
  });
  const move = (id: string, direction: "up" | "down") => startTransition(async () => {
    const result = toastResult(await track(moveRecurringSearch({ id, direction })));
    if (!result.ok) return;
    setSearches(result.data);
    router.refresh();
  });

  return (
    <Card padding="none" className="flex flex-col gap-4 px-7 py-[26px]">
    <div>
      <h3 className="text-field font-medium">循环搜索（{searches.length}/{MAX_AGENT_SEARCHES}）</h3>
      <p className="text-meta text-muted">
        最多 {MAX_AGENT_SEARCHES} 个命名搜索，包括已停用的。已启用的搜索按此顺序，通过 设置 → 职位搜索 中的共享来源运行。已收藏、已忽略和已投递的职位不会进入待审队列。
      </p>
    </div>
    <ol className="flex flex-col gap-4">
      {searches.map((search, index) => (
        <li key={search.id} className="flex flex-col gap-3 border-t border-line pt-4">
          <Toggle
            label={<span className="[overflow-wrap:anywhere]">{search.name}</span>}
            aria-label={controlName(search, index)}
            description={search.enabled ? "已启用" : "已停用"}
            checked={search.enabled}
            disabled={pending || editing !== null}
            onCheckedChange={(enabled) => toggle(search, enabled)}
          />
          <Link href={searchHref(search.query)} className="text-meta text-muted break-words underline underline-offset-2">
            在“找工作”中预览 {controlName(search, index)}
          </Link>
          <p className="text-meta text-muted break-words">
            {search.query.keywords}{search.query.place ? ` · ${search.query.place}` : ""} · {search.query.country.toUpperCase() || "请选择国家"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" aria-label={`编辑 ${controlName(search, index)}`} disabled={pending || editing !== null} onClick={() => setEditing(search)}>
              编辑
            </Button>
            {(["up", "down"] as const).map((direction) => (
              <Button
                key={direction}
                variant="secondary"
                size="sm"
                aria-label={`${direction === "up" ? "上移" : "下移"}：${controlName(search, index)}`}
                disabled={pending || editing !== null || (direction === "up" ? index === 0 : index === searches.length - 1)}
                onClick={() => move(search.id, direction)}
              >
                {direction === "up" ? "上移" : "下移"}
              </Button>
            ))}
            <Button variant="danger-text" size="sm" aria-label={`删除 ${controlName(search, index)}`} disabled={pending || editing !== null} onClick={() => setDeleting(search)}>
              删除
            </Button>
          </div>
        </li>
      ))}
    </ol>
    {editing !== null ? (
      <SearchEditor
        key={typeof editing === "string" ? editing : editing.id}
        search={editing === "new" ? null : editing}
        suggestedQuery={suggestedQuery}
        sort={searches.reduce((max, row) => Math.max(max, row.sort + 1), 0)}
        source={source}
        countries={countries}
        onCancel={() => setEditing(null)}
        onSave={(saved) => {
          update(saved);
          setEditing(null);
        }}
      />
    ) : (
      <Button variant="secondary" disabled={pending || searches.length >= MAX_AGENT_SEARCHES} onClick={() => setEditing("new")}>
        添加搜索
      </Button>
    )}
    <ConfirmDialog
      open={deleting !== null}
      onOpenChange={(open) => !open && setDeleting(null)}
      title={`删除“${deleting?.name ?? "搜索"}”？`}
      description="已有候选职位及其历史搜索标签会保留在待审队列中。这不会删除已收藏的职位或申请。"
      confirmLabel="删除搜索"
      onConfirm={() => {
        if (!deleting) return;
        const id = deleting.id;
        startTransition(async () => {
          const result = toastResult(await track(deleteRecurringSearch({ id })));
          if (!result.ok) return;
          setSearches((rows) => rows.filter((row) => row.id !== id));
          setDeleting(null);
          router.refresh();
        });
      }}
    />
    </Card>
  );
}

function SearchEditor({ search, suggestedQuery, sort, source, countries, onCancel, onSave }: {
  search: SavedAgentSearch | null;
  suggestedQuery?: SearchQuery;
  sort: number;
  source: JobSource | null;
  countries: readonly Country[];
  onCancel: () => void;
  onSave: (search: SavedAgentSearch) => void;
}) {
  const track = useTrackSave();
  const [name, setName] = useState(search?.name ?? "");
  const [query, setQuery] = useState(search?.query ?? suggestedQuery ?? EMPTY_QUERY);
  const [enabled, setEnabled] = useState(search?.enabled ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const patch = (change: Partial<SearchQuery>) => setQuery((current) => ({ ...current, ...change }));
  return <form aria-label={search ? `编辑 ${search.name}` : "新建循环搜索"} className="flex flex-col gap-4 border-t border-line pt-4" onSubmit={(event) => {
    event.preventDefault();
    const input = { name, query, enabled, sort: search?.sort ?? sort };
    const parsed = agentSearchInputSchema.safeParse(input);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (enabled && !query.country) {
      setError("请为已启用的搜索选择国家。");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = toastResult(await track(saveRecurringSearch({ ...input, id: search?.id })));
      if (result.ok) onSave(result.data);
      else setError(result.error);
    });
  }}>
    <fieldset disabled={pending} className="flex min-w-0 flex-col gap-4">
      <legend className="mb-3 text-field font-medium">{search ? "编辑搜索" : "添加循环搜索"}</legend>
       <Input label="搜索名称" value={name} maxLength={100} autoFocus onChange={(event) => setName(event.target.value)} />
       <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
         <SearchFields value={query} onChange={patch} source={source} countries={countries} />
       </div>
      <RemoteOnlyField value={query} onChange={patch} source={source} />
      <Toggle label="启用此搜索" checked={enabled} onCheckedChange={setEnabled} />
       {error && <p role="alert" className="text-meta text-error">{error}</p>}
       <div className="flex flex-wrap gap-2">
         <Button type="submit">{pending ? "正在保存…" : "保存搜索"}</Button>
         <Button type="button" variant="secondary" onClick={onCancel}>取消</Button>
       </div>
    </fieldset>
  </form>;
}
