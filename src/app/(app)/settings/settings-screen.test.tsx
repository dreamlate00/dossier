import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SettingsScreen } from "./settings-screen";

describe("SettingsScreen", () => {
  it("has the header and the six sections, the current one marked (E10-1)", () => {
    render(
      <SettingsScreen section="data">
        <p>Section body</p>
      </SettingsScreen>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "设置" })).toBeInTheDocument();
    expect(screen.getByText(/^It's your server, so it's your call\./)).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Settings sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["AI 服务", "职位搜索", "评分", "求职助手", "文档", "Google", "MCP 连接器", "你的数据", "About"]);
    expect(within(nav).getByRole("link", { name: "你的数据" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "你的数据" })).toHaveAttribute("href", "/settings?section=data");
    expect(within(nav).getByRole("link", { name: "About" })).not.toHaveAttribute("aria-current");
    expect(screen.getByText("Section body")).toBeInTheDocument();
  });
});
