/** User-facing messages shared by Server Actions, route handlers and the pages calling them. */
export const messages = {
  signedOut: "你已退出登录。请重新登录后继续。",
  invalidInput: "部分内容无效。请检查标出的字段。",
  unexpected: "服务器出错了，请重试。",
  crossOrigin: "该请求不是来自 Dossier 页面，已被拦截。",
  offline: "无法连接 Dossier。请检查网络后重试。",
} as const;
