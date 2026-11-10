"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

/** When a screen in the app fails to load (E11-4); the sidebar stays. */
export default function AppError(props: ErrorPageProps) {
  return <ScreenError {...props} title="此页面未能加载" elsewhere={{ href: "/applications", label: "打开你的申请" }} />;
}
