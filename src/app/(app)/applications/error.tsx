"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ApplicationsError(props: ErrorPageProps) {
  return <ScreenError {...props} title="你的申请未能加载" />;
}
