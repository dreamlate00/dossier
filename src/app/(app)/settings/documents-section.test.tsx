import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";

import { addDocumentLanguage, updateSettings } from "./actions";
import { DocumentsSection, type DocumentSettings } from "./documents-section";

vi.mock("./actions", () => ({
  updateSettings: vi.fn(async () => ({ ok: true, data: null })),
  addDocumentLanguage: vi.fn(async ({ name }: { name: string }) => ({ ok: true, data: { language: name, added: true } })),
}));
vi.mock("@/components/toast", () => ({ toast: vi.fn(), toastResult: (result: unknown) => result }));

const initial: DocumentSettings = {
  documentsToWrite: "both",
  paper: "A4",
  dateFormat: "DAY_MONTH_YEAR",
  defaultTone: "WARM",
  docLanguage: null,
  resumeLanguage: null,
  customLanguages: ["Farsi"],
  fileNamePattern: "{name} – {company} – {doc}",
  includeRefs: false,
};
const preview = { name: "李小明", company: "Ledgerly", role: "高级产品设计师" };
const open = () => render(<DocumentsSection initial={initial} preview={preview} />);

beforeEach(() => {
  vi.mocked(updateSettings).mockClear();
  vi.mocked(addDocumentLanguage).mockClear();
  vi.mocked(toast).mockClear();
});

describe("Documents settings (E10-3)", () => {
  it("has the defaults for every new application", () => {
    open();
    expect(screen.getByRole("heading", { name: "文档" })).toBeInTheDocument();
    expect(screen.getByText("每份新申请的默认设置。你仍可以按职位单独修改。")).toBeInTheDocument();
    expect(screen.getByLabelText("纸张大小")).toHaveDisplayValue("A4");
    expect(screen.getByLabelText("日期格式")).toHaveDisplayValue("27 September 2026");
    expect(screen.getByLabelText("求职信语气")).toHaveDisplayValue("Warm");
    expect(screen.getByRole("switch", { name: "包含推荐人" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByLabelText("要撰写的文档")).toHaveDisplayValue("简历和求职信");
  });

  it("offers the posting's language, the 21 built-in ones and the user's own", () => {
    open();
    const options = [...(screen.getByLabelText("撰写文档使用的语言") as HTMLSelectElement).options].map((option) => option.text);
    expect(options[0]).toBe("The posting's language");
    expect(options).toHaveLength(1 + 21 + 1 + 1);
    expect(options.slice(-2)).toEqual(["Farsi", "其他语言…"]);
  });

  it("saves each choice at once", async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(screen.getByLabelText("纸张大小"), "LETTER");
    expect(updateSettings).toHaveBeenLastCalledWith({ paper: "LETTER" });
    await user.selectOptions(screen.getByLabelText("撰写文档使用的语言"), "Dutch");
    expect(updateSettings).toHaveBeenLastCalledWith({ docLanguage: "Dutch" });
    await user.selectOptions(screen.getByLabelText("撰写文档使用的语言"), "The posting's language");
    expect(updateSettings).toHaveBeenLastCalledWith({ docLanguage: null });
    await user.click(screen.getByRole("switch", { name: "包含推荐人" }));
    expect(updateSettings).toHaveBeenLastCalledWith({ includeRefs: true });
  });

  it("chooses which documents New application writes (#367)", async () => {
    const user = userEvent.setup();
    open();
    const select = screen.getByLabelText("要撰写的文档") as HTMLSelectElement;
    expect([...select.options].map((option) => option.text)).toEqual(["简历和求职信", "仅简历", "仅求职信"]);
    await user.selectOptions(select, "仅简历");
    expect(updateSettings).toHaveBeenLastCalledWith({ documentsToWrite: "resume" });
  });

  it("picks the base resume's language from the built-in ones, English by default", async () => {
    const user = userEvent.setup();
    open();
    const select = screen.getByLabelText("基础简历语言") as HTMLSelectElement;
    expect(select).toHaveDisplayValue("English");
    expect(select.options).toHaveLength(21);
    expect(select).toHaveAccessibleDescription("用于其标题和日期。定制文档使用所属申请的语言。");
    await user.selectOptions(select, "German");
    expect(updateSettings).toHaveBeenLastCalledWith({ resumeLanguage: "German" });
    await user.selectOptions(select, "English");
    expect(updateSettings).toHaveBeenLastCalledWith({ resumeLanguage: null });
  });

  it("adds another language", async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(screen.getByLabelText("撰写文档使用的语言"), "其他语言…");
    const box = screen.getByRole("textbox", { name: "其他语言" });
    expect(box).toHaveAttribute("placeholder", "例如：波斯语");
    await user.type(box, "Hebrew{Enter}");
    expect(addDocumentLanguage).toHaveBeenCalledWith({ name: "Hebrew" });
    expect(toast).toHaveBeenCalledWith("Added Hebrew. Output quality depends on how well your model knows it.");
    expect(screen.getByLabelText("撰写文档使用的语言")).toHaveDisplayValue("Hebrew");
  });

  it("picks a language that's already there without a toast", async () => {
    const user = userEvent.setup();
    vi.mocked(addDocumentLanguage).mockResolvedValueOnce({ ok: true, data: { language: "Dutch", added: false } });
    open();
    await user.selectOptions(screen.getByLabelText("撰写文档使用的语言"), "其他语言…");
    await user.type(screen.getByRole("textbox", { name: "其他语言" }), "dutch");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByLabelText("撰写文档使用的语言")).toHaveDisplayValue("Dutch");
    expect(toast).not.toHaveBeenCalled();
  });

  it("inserts file name tokens at the cursor and previews the name", async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByRole("status")).toHaveTextContent("Jane Doe – Ledgerly – Resume.pdf");
    const input = screen.getByLabelText("PDF 文件名") as HTMLInputElement;
    input.setSelectionRange(0, 0);
    await user.click(screen.getByRole("button", { name: "{date} Download date" }));
    expect(input).toHaveValue("{date}{name} – {company} – {doc}");
    expect(screen.getByRole("status").textContent).toMatch(/^\d{4}-\d{2}-\d{2}Jane Doe – Ledgerly – Resume\.pdf$/);
  });
});
