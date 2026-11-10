import Link from "next/link";

import { ScreenMessage } from "@/components/screen-message";
import { buttonClassName } from "@/components/ui/button";

/** An application id that doesn't exist, e.g. one that was deleted (E11-4). */
export default function ApplicationNotFound() {
  return (
    <ScreenMessage
      title="找不到这份申请"
      actions={
        <Link href="/applications" className={buttonClassName("primary", "md", "hover:text-on-primary")}>
          返回申请列表
        </Link>
      }
    >
      <p>它可能已被删除，或链接不完整。你的其他申请都还在。</p>
    </ScreenMessage>
  );
}
