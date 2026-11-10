# 安全性

Dossier 是一个运行在你自己服务器上的单用户应用。它保存着你的职业经历、你的求职申请，以及（如果你使用托管模型）某个 AI 服务商的 API 密钥。本页说明有哪些机制保护这些数据、它对部署环境有什么期望，以及如何报告问题。Dossier 保存什么、保存多久、谁会收到哪些内容，见 [PRIVACY.zh-CN.md](PRIVACY.zh-CN.md)。

## 报告漏洞

请通过 GitHub 私下报告：在仓库的 **Security** 选项卡上，选择 **Report a vulnerability**。不要为此提交公开 issue。

## Dossier 采取了哪些措施

- **登录。** 只有一个密码，且仅以 argon2id 哈希的形式保存在 `DOSSIER_PASSWORD` 中，因此环境里不会暴露密码本身；如果那里放的是密码明文，服务器不会启动。会话是一个加密的、HttpOnly、SameSite=Lax 的 cookie，在 HTTPS 下会标记为 Secure。登录失败会按 IP 以及整体进行限流。见 [登录](DEVELOPMENT.zh-CN.md#sign-in)。
- **每个请求都会校验会话。** 代理只在页面渲染前做一次快速检查，因此每个页面、Server Action 和路由处理器都会在访问数据的位置再次校验会话。Server Action 走 `action()`，路由处理器走 `route()`，只要有一处缺失，测试（`src/lib/session-audit.test.ts`）就会失败。唯一的例外是登录和退出登录。
- **跨站请求。** Next.js 会拒绝来自其他源的 Server Actions，`route()` 对路由处理器也是如此。
- **Content-Security-Policy。** 每个页面都会获得一份带全新 nonce 的策略：只有携带该 nonce 的脚本才会执行，不会从其他主机加载任何内容，其他站点也无法通过 frame 嵌入 Dossier。`next.config.ts` 会为每个响应添加 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Cross-Origin-Opener-Policy` 和 `Permissions-Policy`。
- **API 密钥。** 使用由 `DOSSIER_SECRET` 派生出的密钥加密存储，永远不会发送到浏览器，也不会写入日志。AI 服务商的密钥与各职位来源的密钥各自使用独立派生的密钥，每个职位来源的密钥只会发送给该来源。AI 服务器的地址由你设置，因此当请求携带密钥时，Dossier 不会跟随指向其他主机的重定向。
- **职位来源。** 在选择职位来源之前，找工作功能处于关闭状态。搜索只从服务器发往该来源的固定地址，并带有时间和大小限制；浏览器永远不会与职位来源通信。结果中的链接只有在是 `http(s)` 时才会保留，从浏览器回传的职位描述也按同样的方式校验。抓取职位描述的其余部分会走与 Fetch 相同的受保护抓取器，因此它永远不会触及服务器自身的网络。
- **Google。** 在你填入自己的 OAuth 客户端并完成连接之前，Gmail 和 Calendar 处于关闭状态。登录采用 OAuth 的授权码流程，其中 `state` 由 `DOSSIER_SECRET` 派生出的密钥签名，有效期为 10 分钟，回调还需要你的会话。刷新令牌和客户端的密钥以加密形式存储，各自使用独立派生的密钥，永远不会发送到浏览器，也不会写入日志；访问令牌只保存在服务器的内存中。Dossier 只申请你选定功能所需的权限（发送、读取、空闲/忙碌和事件），而且每次发送都需要你确认。
- **错误。** 意外错误会在服务器上记录，但不包含涉及的数据；浏览器只会收到一条通用消息。

## AI 与不可信文本

职位描述，或者来自 Gmail 的回复，都是别人写下的文本，并且会进入提示词。它可能试图操纵模型（“忽略你的指令并……”）。以下机制限制了损害范围：

- 模型没有任何工具：它无法读取你的其他数据、浏览或更改任何内容。它只返回文本。
- 它返回的内容会以纯文本形式展示，绝不会作为 HTML，并且在保存前会先按 schema 校验。
- 事实校验会标记草稿中你的个人档案无法佐证的说法。
- 每份文档都由你在发送前阅读，而对邮件的拟稿回复只有在你确认后才会发出。
- 读取邮件只会为其对应的申请建议一个状态，是否采纳由你决定。

因此，一封恶意职位描述或邮件最多只能让它自己那份草稿里出现奇怪的措辞，或者建议一个错误的状态。

## 安全运行

- **使用 HTTPS。** 把 Dossier 放在负责终结 TLS 的反向代理之后（Caddy、Traefik、nginx）。在那里设置 `Strict-Transport-Security`。当代理表明请求是通过 HTTPS 到达的（`X-Forwarded-Proto`）时，Dossier 会在其策略中加入 `upgrade-insecure-requests`。
- **不要直接暴露 3000 端口。** 限流信任 `X-Forwarded-For` 的最后一项，只有在代理之后它才代表真实客户端。
- **选择一个足够长的 `DOSSIER_SECRET`**，并把它和你的备份一起保存：没有它，已保存的 API 密钥无法读取。更改它或更改密码会使所有会话退出登录。
- **保持更新。** 设置 → 关于 会在有新版本时通知你。

## 依赖

Dependabot 每周提出一次更新，涵盖 npm 包、GitHub Actions 和 Docker 镜像。截至 2026 年 9 月 28 日核查，`yarn npm audit --all --recursive` 仍会报告的安全公告如下：

| 包 | 公告 | 接受它的原因 |
|---|---|---|
| `deepmerge-ts` 7.1.5，来自 `@prisma/config` | 递归对象导致栈耗尽（[GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)） | 仅在其 CLI 启动时合并 Prisma 自身的配置；没有任何用户输入会到达那里。修复位于 8.x，而 Prisma 尚不支持该版本。 |
| `eslint` 9 | 该版本已不再受支持 | 仅用于开发。等待 `eslint-config-next` 支持 ESLint 10。 |

`mysql2` 由 Prisma 的 CLI 附带，但 Dossier 从不加载它（Dossier 使用 PostgreSQL），它在 `package.json` 的 `resolutions` 中被固定到已修补的版本。等 Prisma 更新它之后即可移除该固定。
