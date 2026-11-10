"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ProfileError(props: ErrorPageProps) {
  return <ScreenError {...props} title="你的档案未能加载" />;
}
