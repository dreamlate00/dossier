"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ApplicationError(props: ErrorPageProps) {
  return <ScreenError {...props} title="这份申请未能加载" elsewhere={{ href: "/applications", label: "返回申请列表" }} />;
}
