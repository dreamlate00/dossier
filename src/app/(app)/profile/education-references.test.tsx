import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ProfileData } from "@/lib/profile";

import { createReference, saveEducation, saveReference } from "./actions";
import { EducationSection } from "./education-section";
import { ReferencesSection } from "./references-section";

vi.mock("./actions", () => ({
  createEducation: vi.fn(),
  saveEducation: vi.fn(async () => ({ ok: true, data: null })),
  removeEducation: vi.fn(async () => ({ ok: true, data: null })),
  restoreEducation: vi.fn(),
  createReference: vi.fn(),
  saveReference: vi.fn(async () => ({ ok: true, data: null })),
  removeReference: vi.fn(async () => ({ ok: true, data: null })),
  restoreReference: vi.fn(),
}));
vi.mock("@/components/toast", () => ({ toast: vi.fn() }));

const profile: ProfileData = {
  basics: {} as ProfileData["basics"],
  skills: [],
  languages: [],
  experience: [],
  projects: [],
  education: [
    { id: "d1", degree: "MSc Design for Interaction", school: "TU Delft", notes: "", startYear: 2013, startMonth: null, endYear: 2015, endMonth: null, current: false },
  ],
  certifications: [],
  publications: [],
  references: [
    { id: "r1", name: "John Doe", relation: "前经理", company: "Northwind Logistics", email: "john.doe@example.com", phone: "" },
  ],
  customSections: [],
  facts: [],
  photo: null,
};

function Harness({ section }: { section: "education" | "references" }) {
  const [state, setState] = useState(profile);
  const update = (change: (profile: typeof state) => typeof state) => setState(change);
  return section === "education" ? (
    <EducationSection profile={state} update={update} order="date" />
  ) : (
    <ReferencesSection profile={state} update={update} />
  );
}

describe("教育经历", () => {
  beforeEach(() => vi.clearAllMocks());

  it("summarises an entry: degree, school and dates", () => {
    render(<Harness section="education" />);
    const card = screen.getByRole("button", { name: /MSc Design for Interaction/ });
    expect(card).toHaveTextContent("TU Delft");
    expect(card).toHaveTextContent("2013 – 2015");
    expect(screen.getByRole("button", { name: "+ Add education" })).toBeInTheDocument();
  });

  it("edits the fields, with '仍在就读' in place of the end date", async () => {
    const user = userEvent.setup();
    render(<Harness section="education" />);
    await user.click(screen.getByRole("button", { name: /MSc Design/ }));
    expect(screen.getByLabelText("学位或课程")).toHaveValue("MSc Design for Interaction");
    expect(screen.getByLabelText("学校")).toHaveValue("TU Delft");
    expect(screen.getByLabelText("备注")).toHaveAttribute("placeholder", "论文、荣誉，任何值得一提的内容");

    await user.click(screen.getByLabelText("仍在就读"));
    expect(screen.getByLabelText("Finished year")).toBeDisabled();
    await waitFor(() => expect(saveEducation).toHaveBeenCalledWith(expect.objectContaining({ id: "d1", current: true })), { timeout: 2000 });
    expect(screen.getByRole("button", { name: /MSc Design/, expanded: true })).toHaveTextContent("2013 – Present");
  });
});

describe("推荐人", () => {
  beforeEach(() => vi.clearAllMocks());

  it("summarises a reference: name, relation · company and email", () => {
    render(<Harness section="references" />);
    const card = screen.getByRole("button", { name: /John Doe/ });
    expect(card).toHaveTextContent("Former manager · Northwind Logistics");
    expect(card).toHaveTextContent("john.doe@example.com");
  });

  it("adds a reference and saves what you type", async () => {
    const user = userEvent.setup();
    vi.mocked(createReference).mockResolvedValue({ ok: true, data: { id: "r2", name: "", relation: "", company: "", email: "", phone: "" } });
    render(<Harness section="references" />);
    await user.click(screen.getByRole("button", { name: "+ Add a reference" }));
    expect(await screen.findByRole("button", { name: /新推荐人/, expanded: true })).toBeInTheDocument();
    for (const label of ["姓名", "你们的关系", "公司", "邮箱", "电话"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("姓名")).toHaveFocus();
    await user.type(screen.getByLabelText("姓名"), "张三");
    await waitFor(() => expect(saveReference).toHaveBeenLastCalledWith(expect.objectContaining({ id: "r2", name: "张三" })), { timeout: 2000 });
  });
});
