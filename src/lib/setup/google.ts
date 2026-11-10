import { WIKI, type Instruction } from "./instructions";

// The setup guide's Gmail and Calendar step (E21-5): Google Cloud's steps,
// as Google's docs gave them on 5 November 2026 (Google Auth Platform's
// Branding, Audience and Clients pages).

export const GOOGLE_STEPS: readonly Instruction[] = [
  {
    text: "用你的 Google 账户登录 Google Cloud，创建一个项目。命名为 **Dossier**，然后点击 **创建**。",
    link: { href: "https://console.cloud.google.com/projectcreate", label: "Google Cloud" },
  },
  {
    text: "启用 Gmail API：确认页面顶部已选中你的新项目，然后点击 **启用**。",
    link: { href: "https://console.cloud.google.com/apis/enableflow;apiid=gmail.googleapis.com", label: "Gmail API" },
  },
  {
    text: "用同样的方式启用 Google Calendar API。",
    link: { href: "https://console.cloud.google.com/apis/enableflow;apiid=calendar-json.googleapis.com", label: "Google Calendar API" },
  },
  {
    text: "设置登录屏幕：点击 **开始使用**，应用名称填 **Dossier**，填写你的邮箱，选择 **外部**，再次输入邮箱，同意政策并点击 **创建**。",
    link: { href: "https://console.developers.google.com/auth/branding", label: "品牌" },
  },
  {
    text: "打开 **受众**，点击 **发布应用** 并确认。在发布之前，Google 每 7 天会结束一次连接。",
    link: { href: "https://console.developers.google.com/auth/audience", label: "受众" },
  },
  {
    text: "打开 **客户端**，点击 **创建客户端**。选择 **Web 应用**，命名为 Dossier。在 **已获授权的重定向 URI** 下点击 **添加 URI**，粘贴下方地址。不要勾选 **将此客户端用于 AI 智能体**，然后点击 **创建**。",
    link: { href: "https://console.developers.google.com/auth/clients", label: "客户端" },
  },
  { text: "将 **客户端 ID** 和 **客户端密钥** 复制到下方字段。Google 只显示一次密钥，请在关闭窗口前复制。" },
  {
    text: "点击 **连接 Google**。Google 会提示应用未经验证：这是你自己的应用，请点击 **高级**，再点击 **继续前往 Dossier（不安全）**，并允许它请求的权限。",
  },
];

export const GOOGLE_HELP = `${WIKI}/Connecting-Gmail-and-Calendar`;

/**
 * Why Google won't take this redirect address, if it won't: it wants https,
 * except on localhost, and a name rather than an IP address.
 */
export function googleAddressProblem(redirectUri: string): "http" | "ip" | null {
  const { protocol, hostname } = new URL(redirectUri);
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.startsWith("[")) return "ip";
  return protocol === "https:" ? null : "http";
}
