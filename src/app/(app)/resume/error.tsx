"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ResumeError(props: ErrorPageProps) {
  return <ScreenError {...props} title="你的基础简历未能加载" />;
}
