"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function StartupsError(props: ErrorPageProps) {
  return <ScreenError {...props} title="初创公司未能加载" />;
}
