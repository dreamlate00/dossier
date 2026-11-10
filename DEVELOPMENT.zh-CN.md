# 开发 Dossier

Next.js 16（App Router）+ Prisma 7 + PostgreSQL 18，使用 Docker Compose 和 Yarn 4 运行。宿主机上不运行任何东西：所有命令都通过容器执行。安装与运行 Dossier 请见 [README](README.zh-CN.md)；安全机制请见 [SECURITY.md](SECURITY.zh-CN.md)。

## 快速开始

```bash
cp .env.example .env
docker compose build
docker/bin/yarn hash-password   # set DOSSIER_PASSWORD in .env to what it prints
# set DOSSIER_SECRET (openssl rand -base64 32) in .env
docker compose up
```

打开 [http://localhost:3000](http://localhost:3000)。源码是 bind mount 挂载的，因此修改后会自动热重载。

`.env.example` 记录了每个变量。当 `DOSSIER_PASSWORD` 或 `DOSSIER_SECRET` 缺失、`DOSSIER_PASSWORD` 不是密码哈希，或密钥长度少于 32 个字符时，服务器会拒绝启动，并记录需要修复哪个变量。
服务端代码从经过校验的 `env` 对象读取配置，而不是 `process.env`：

```ts
import { env } from "@/lib/env";
```

每次启动时，`app` 容器会依次运行 `prisma generate`、`prisma migrate deploy`，然后是 `next dev`。
Postgres 也在 `localhost:5432` 上暴露给宿主工具使用，采用 `.env` 中的 `DATABASE_URL`。

## Yarn

依赖存放在容器里（一个命名的 `node_modules` 卷），而不是宿主机上。
通过 `docker/bin/yarn` 运行 yarn，它会使用正在运行的 `app` 容器；如果该容器已停止，则使用一个一次性容器：

```bash
docker/bin/yarn add <package>
docker/bin/yarn install   # after pulling changes to yarn.lock
docker/bin/yarn lint
```

## 数据库

在 `prisma/schema.prisma` 中定义模型，然后创建并应用迁移：

```bash
docker/bin/yarn prisma migrate dev --name <migration-name>
docker compose restart app
```

重启会重新生成 Prisma Client 并加载它；从 Prisma 7 起，`migrate dev` 不再自行运行 `prisma generate`。

### SQLite

当 `DATABASE_URL` 指向一个 SQLite 文件时（`file:/data/dossier.db`），Dossier 也可以运行在 SQLite 文件上，用于不需要数据库服务器的单容器部署。`src/lib/database.ts` 根据 `DATABASE_URL` 选择客户端，`prisma7.config.ts` 则据此选择 schema 和迁移。SQLite 的 schema 是 `prisma/sqlite/schema.prisma`，它由 `prisma/schema.prisma` 生成，而后者始终是唯一需要编辑的那一份。修改它之后，要更新 SQLite schema 并同步生成它的迁移：

```bash
docker/bin/yarn sqlite-schema
docker/bin/yarn prisma migrate dev --name <migration-name>                                                   # PostgreSQL
docker compose exec -e DATABASE_URL=file:/app/data/dev.db app yarn prisma migrate dev --name <migration-name> # SQLite
```

`yarn generate` 会生成两个客户端（容器在启动时会执行）。代码对两者都使用 PostgreSQL 客户端的类型，因此要遵守两种数据库都支持的用法：

- 不要用 `skipDuplicates`（SQLite 没有），也不要用 `SELECT … FOR UPDATE`：用一条不改变任何内容的写操作来锁行，即 `UPDATE "Application" SET id = id WHERE id = …`，这在两种数据库上都可用。
- 在 `prisma.$transaction(async (tx) => …)` 内部，只通过 `tx` 查询。SQLite 只有一个连接，所以通过 `prisma` 发起的查询会一直等到事务结束，从而导致事务超时。
- SQLite 按名称排序枚举，PostgreSQL 按声明顺序排序。
- Prisma 不管理的内容要手工加到两个迁移里：内置主题的删除触发器，以及 Skill 和 Language 唯一名称所用的 `COLLATE NOCASE`（在 PostgreSQL 中是 citext）。SQLite 的 NOCASE 只忽略 ASCII 字母的大小写。
- SQLite 无法原地修改大多数列，因此对于这些列，Prisma 的迁移会重建整张表：创建 `new_<Table>`，复制行，删除旧表并重命名新表。这也会一并丢掉触发器（在 Theme 上）和 `COLLATE NOCASE`（在 Skill 和 Language 上）。当某个迁移重建了这些表之一时，要手工把它们加回去：在 `CREATE TABLE` 中写 `COLLATE NOCASE`，并在重命名之后补上触发器，做法参见 `prisma/sqlite/migrations/20261102120000_init/migration.sql`。缺少其一，SQLite 上的数据库测试就会失败。
- `yarn lint` 会拒绝 `skipDuplicates`，并且有一个测试检查 SQLite 迁移生成的结果与 SQLite schema 完全一致。

要在 Prisma Studio 中浏览和编辑数据行，可按需启动它（直接运行 `docker compose up` 不会启动它），然后打开 [http://localhost:5555](http://localhost:5555):

```bash
docker compose up -d studio
docker compose stop studio   # when you're done
```

在服务端代码中使用共享客户端查询数据库：

```ts
import { prisma } from "@/lib/prisma";
```

JSON 列（文档单元、职位描述中提取的细节、匹配结果、聊天编辑）使用 `src/lib/application-data.ts` 中的 zod schema 校验。
只通过 `src/lib/status-actions.ts` 中的 `setStatus`（或客户端代码中的 `changeStatus()`，它会附带撤销提示）修改申请的状态，以保持漏斗数据一致。

### 种子数据

每次启动都会运行 `prisma db seed`，它创建六个内置主题、一份空的个人档案和默认设置。它绝不会覆盖你的个人档案或设置。要加载原型示例数据（Jane Doe 和九份申请）：

```bash
docker/bin/yarn prisma db seed -- --demo           # refuses if you already have a profile or applications
docker/bin/yarn prisma db seed -- --demo --reset   # deletes your profile and applications first
```

## 数据变更与私有路由

每次变更都通过两个辅助函数之一完成。两者都会先检查会话，把意外错误挡在响应之外（它们会在服务端记录日志，但不包含相关数据），并让 `redirect()` 和 `notFound()` 照常工作。

**Server Actions** 是默认方式。在 `"use server"` 文件中用 `action(schema, handler)` 定义它们：输入会用 zod 校验，action 返回 `{ ok: true, data, toast? } | { ok: false, error, fieldErrors? }`，其中的消息面向用户编写。

```ts
// src/app/(app)/settings/actions.ts
"use server";

import { z } from "zod";

import { action, ActionError } from "@/lib/action";
import { prisma } from "@/lib/prisma";

export const renameTheme = action(
  z.object({ id: z.string(), name: z.string().trim().min(1, "Give the theme a name.") }),
  async ({ id, name }, { toast }) => {
    const theme = await prisma.theme.findUnique({ where: { id } });
    if (!theme) throw new ActionError("That theme no longer exists."); // shown to the user
    await prisma.theme.update({ where: { id }, data: { name } });
    toast(`Renamed to “${name}”.`);
    return { id, name };
  },
);
```

在客户端，`@/components/toast` 中的 `toastResult()` 会显示 action 的 `toast` 或其错误，`toast("…")` 则显示其他任意消息：

```tsx
const result = toastResult(await renameTheme({ id, name }));
```

Next.js 已经会拒绝 `Origin` 与主机（或代理后端的 `X-Forwarded-Host`）不匹配的 Server Actions，因此除非代理会重写主机，否则请让 `experimental.serverActions.allowedOrigins` 保持为空。Action 请求体上限为 1 MB，因此导入之类的大体量上传要走 route handler。

**Route handlers** 用于 Server Action 无法给出的响应：文件（PDF、导出）、上传和进度流。用 `route()` 包裹它们，它还会拒绝跨源请求（403）和未登录请求（401），并把响应标记为 `Cache-Control: private, no-store`，除非处理函数自己设置了该头。

```ts
// src/app/api/pdf/[id]/route.ts
import { route } from "@/lib/route";

export const GET = route<RouteContext<"/api/pdf/[id]">>(async (request, { params }) => {
  const { id } = await params;
  const pdf = await renderPdf(id);
  return new Response(pdf, { headers: { "content-type": "application/pdf" } });
});
```

两者都通过 `src/lib/auth/session.ts` 中的 `getSession()` 获取会话（见[登录](#sign-in)）。

<a name="sign-in"></a>
## 登录

Dossier 只有一个用户，没有账号体系：登录时使用 `DOSSIER_PASSWORD` 这份哈希所对应的那个密码。会话是放在 HttpOnly、SameSite=Lax Cookie 中的一个加密令牌（JWE，密钥来自 `DOSSIER_SECRET`），因此服务端不存储任何内容。会话持续到浏览器关闭，最长 24 小时；勾选“保持登录”则为 30 天。

哈希采用 argon2id，使用 OWASP 推荐的参数（19 MiB、2 轮、1 条 lane），来自 Node 自带的 `crypto.argon2`，由 `docker/bin/yarn hash-password` 生成（`scripts/hash-password.ts`，镜像将其打包为 `hash-password` 命令）。用密码与哈希比对的逻辑在 `src/lib/auth/password-hash.ts`，而 `src/lib/env.ts` 会拒绝任何不是哈希的值。它的写法是 `argon2id:m=19456,t=2,p=1:<salt>:<hash>`，而不是常见的 `$argon2id$v=19$…`，因为 Next.js 和 Docker Compose 会展开 `.env` 文件中的 `$`，即使在引号内也一样。这些参数是每个哈希的一部分，所以以后可以换成更强的参数而不破坏已有哈希。

从侧边栏退出会结束该浏览器中的会话。要在所有地方退出，可将 `DOSSIER_PASSWORD` 设为新的哈希（即使是同一个密码，因为每个哈希都有自己的盐），或轮换 `DOSSIER_SECRET` 并重启：每个会话都带有密码指纹，并用来自该密钥的密钥加密，因此所有已有会话都会失效。轮换密钥也意味着保存在设置中的 API 密钥需要重新输入，因为它们同样用它加密。

在服务端代码中，`getSession()` 返回会话或 null，`verifySession()`（用于页面和布局）在没有会话时会把访客送到 `/login`。`action()` 和 `route()` 已经做了这项检查。

登录失败在 Postgres 中限流：同一个 IP 在一分钟内失败 5 次后，来自该 IP 的尝试会被拒绝 30 秒，然后是 60 秒、120 秒，依次递增，最长 15 分钟。IP 取 `X-Forwarded-For` 的最后一项，在反向代理后面它代表真实客户端，但直接暴露应用时可以被伪造，因此所有 IP 在 10 分钟内合计失败 30 次也会触发退避。如果在开发时把自己锁在外面，可用 `docker compose exec db psql -U postgres -d dossier -c 'DELETE FROM "LoginThrottle"'` 清空计数器。

## AI 服务商

Dossier 使用你在设置 → AI 服务商中选择的模型来阅读职位描述、撰写草稿：通过 Ollama 或 llama.cpp 运行的本地模型、LM Studio、任何兼容 OpenAI 的服务器、Anthropic 或 Mistral。在你于那里保存选择之前，由 `DOSSIER_AI_*` 变量决定（见 `.env.example`）。API 密钥使用由 `DOSSIER_SECRET` 派生的密钥加密存储，且绝不会回传给浏览器。

一个说 OpenAI API 但有些差异的服务器（人们容易搞错的地址、它要求的某个请求头、每个请求都需要的某个字段）不需要有自己的服务商：在 `src/lib/ai/providers/servers.ts` 中为它加一条记录，并在 `servers.test.ts` 中加一个 case 即可。DeepSeek、OpenRouter 和 OpenCode 已经在那里了。

长时间运行的 AI 任务以后台任务的形式执行（`src/lib/jobs`）：页面会随着任务的具名步骤实时跟进，并在重新加载后重新接上。任务的输入和结果包含个人数据，因此不会长期保留：针对某份申请的任务会记录该申请（`startJob(…, { applicationId })`），并随该申请一起删除；已完成的任务在超过设置 → 你的数据中的**任务数据保留时长**后会被删除（`src/lib/jobs/retention.ts`）。不要在任务里保留需要活过这个期限的内容；toast 上的撤销、以及页面重新加载后重新接上任务，都没有问题。提示词位于 `src/lib/ai/tasks`；在严格模式（“绝不编造经历”，默认开启）下，事实守卫会标出个人档案和职位描述中都没有的姓名和数字。

用量界面会显示每个任务消耗的 token，以服务器统计的数值为准。每个请求都会标明其任务（`task`，取自 `src/lib/usage.ts` 中 `USAGE_TASKS` 的一项，新任务在这里获得自己的标签），服务商会把每个回答的计数传给 `call.used`，服务器未提供时为 null。这也包括它再次请求的回答和以错误告终的回答，因为它们同样消耗了 token。提示词和回答的内容都不会被保留。

要在没有托管服务商的情况下试用 AI 功能，可以在 Docker 中运行一个小模型：

```bash
docker compose up -d ollama
docker compose exec ollama ollama pull qwen2.5:3b   # about 2 GB
```

然后在设置中选择本地模型，地址填 `http://ollama:11434`（在 Docker 内部，`localhost` 指的是应用自己的容器）。Ollama 镜像约占 9 GB 磁盘，3B 模型运行时约占 3 GB 内存；用完后执行 `docker compose stop ollama`。

测试使用模拟服务商。要用真实模型检验服务商和提示词，请运行真实调用测试，否则它们会被跳过：

```bash
docker compose exec -e AI_LIVE=ollama app yarn vitest run src/lib/ai/providers.live.test.ts src/lib/ai/tasks/tasks.live.test.ts
```

`AI_LIVE=mistral` 则改为检查 Mistral，密钥可来自在设置 → AI 服务商中选择 Mistral 时保存的密钥，或用 `-e` 传入的 `DOSSIER_AI_KEY`（以及 `DOSSIER_AI_MODEL`）。

`AI_LIVE=anthropic` 以同样的方式在 `providers.live.test.ts` 中检查 Anthropic，密钥可来自选择 Anthropic 时保存的密钥，或通过 `-e DOSSIER_AI_KEY=…` 传入（以及 `DOSSIER_AI_MODEL`，默认为 `claude-haiku-4-5`）。除服务商检查外，它还会从一份简短简历导入个人档案：个人档案的 schema 对 API 的结构化输出来说太大，因此改为放进提示词里（#230）。

`AI_LIVE=lmstudio` 检查 LM Studio，模型可来自在设置中选择 LM Studio 时保存的模型，或通过 `-e DOSSIER_AI_MODEL=…` 传入（以及 `DOSSIER_AI_URL`，默认为 `http://host.docker.internal:1234`）。未加载的模型会被加载，并一直保持加载状态，直到你将其弹出。

## 职位搜索

找工作（`/jobs`）会搜索在设置 → 职位搜索中选择的职位来源：JSearch、Adzuna、FreeHire 或 Bundesagentur für Arbeit。在保存选择之前，由 `DOSSIER_JOBS_SOURCE` 和相关密钥变量决定（见 `.env.example`）。在代码中，“job”已经指后台任务（`Job`、`src/lib/jobs`），所以招聘广告称为“职位描述”（posting），职位搜索相关代码位于 `src/lib/job-search`：

- `search.ts` 和 `sources.ts`：每个来源映射到的查询与职位描述结构、URL 格式，以及各来源覆盖的范围。与浏览器共享。
- 每个来源一个适配器（`jsearch.ts`、`adzuna.ts`、`arbeitsagentur.ts`、`freehire.ts`），由 `index.ts` 统一暴露；它会检查国家，在内存中缓存结果 30 分钟，并在某个来源发生变化或没有响应时记录日志，且不包含搜索内容。失败会抛出 `JobSearchError`，其中带有供界面显示的消息。
- `config.ts`：当前生效的来源和密钥。职位来源密钥像 AI 密钥一样加密，每类密钥使用各自派生的密钥（`src/lib/secrets.ts`）。FreeHire 不需要密钥；设置 `DOSSIER_FREEHIRE_URL` 后，它会指向一个自托管的目录。
- `src/lib/postings.ts`：`Posting` 表保存用户收藏、忽略或据以发起申请的职位描述。`src/lib/posting-searches.ts`：每次搜索都与其找到的结果一起保存（`PostingSearch`），直到用户删除，因此再次打开某次搜索时不会向来源发出任何请求。

测试使用按各来源结构构造的应答数据（`src/test/job-search-fixtures.ts`）。真实调用测试会检查真实服务，否则会被跳过。JSearch 和 Adzuna 会消耗你套餐中的搜索次数；Arbeitsagentur 和 FreeHire 免费：

```bash
docker compose exec -e JOBS_LIVE=jsearch -e JSEARCH_TEST_KEY=… app yarn vitest run src/lib/job-search/jsearch.live.test.ts
docker compose exec -e JOBS_LIVE=arbeitsagentur app yarn vitest run src/lib/job-search/sources.live.test.ts
docker compose exec -e JOBS_LIVE=adzuna -e ADZUNA_TEST_APP_ID=… -e ADZUNA_TEST_KEY=… app yarn vitest run src/lib/job-search/sources.live.test.ts
docker compose exec -e JOBS_LIVE=freehire app yarn vitest run src/lib/job-search/sources.live.test.ts
```

<a name="scoring"></a>
## 评分

找工作中的评分和求职助手都会按设置 → 评分中所选的方式（`src/lib/scoring`）为职位描述打分：AI 模型的 `score-posting` 任务，或 TypeSafe 的 System One 模型 Jev（使用用户的 TypeSafe 密钥）。在保存选择之前，由 `DOSSIER_SCORER` 和 `DOSSIER_TYPESAFE_KEY` 决定。`index.ts` 中的 `loadPostingScorer()` 会初始化其中一种；两者都会给出 0 到 100 的分数，最多附带四条原因和三项警示，并由 `scoredWith` 指明打分来源。

Jev 回答类型化的问题，不生成文本，因此 `jev.ts` 在一次请求中询问：关于整份职位描述的三个 Score（个人档案覆盖了多少、过往工作有多接近、级别如何）、三个 Noul（个人档案无法满足的地点或工作许可、缺少的语言、内容太少无法判断的职位描述），以及对于 `posting-lines.ts` 找到的每一行（项目符号和句子，折行的会拼接起来），它是否向申请人提出，以及个人档案是否体现了这一点。代码会加权这些 Score（`JEV_WEIGHTS`），对不匹配项扣分，并引用相应行：“符合：…”“缺少：…”。`typesafe.ts` 是 HTTP 客户端：它会重试 429 和 529，并把失败转换为带面向用户消息的 `AiError`。

真实调用测试会用设置 → 评分中保存的密钥，或 `DOSSIER_TYPESAFE_KEY`，去询问真实的 Jev，并在该账号上消耗 token。`check` 用演示个人档案给两条职位描述打分；`compare` 会用数据库中的个人档案重新给求职助手最近的 40 个候选打分，并打印 Jev 的分数与 AI 模型的分数对比、每条职位描述的处理结果，以及在 AI 模型分数上最接近的权重。要在自己的数据上对比，请先把它的导出文件导入开发版应用（设置 → 你的数据，该操作会先备份现有数据）：

```bash
docker compose exec -e JEV_LIVE=check app yarn vitest run src/lib/scoring/jev.live.test.ts
docker compose exec -e JEV_LIVE=compare app yarn vitest run src/lib/scoring/jev.live.test.ts
```

## 你的数据

设置 → 你的数据会把所有内容导出为单个 JSON 文件（个人档案、自定义主题、设置、带历史的申请、文档、聊天和笔记，以及从找工作保留下来的职位描述），并能导入这样的文件来恢复。导入会在一个事务中替换所有数据，在此之前会把当前数据备份到 `DOSSIER_DATA_DIR/backups`（默认为 `/data`；开发环境中为 `./data`，该目录被 git 忽略）。“下载所有 PDF”也会把每份定制文档打包到该目录下的 `downloads` 中，并在下载完成后删除 zip。

开启“每晚备份”（默认开启）后，应用会在服务器时间每天 03:00 把同样的导出写入 `backups`，并删除早于 `DOSSIER_BACKUP_RETENTION_DAYS`（默认 14 天）的备份。定时器运行在应用进程内部，因此请只运行一个应用实例。这些是应用自己的备份：还要按你的主机所采用的方式备份 PostgreSQL 数据库本身（例如定时执行 `pg_dump`），或备份 SQLite 文件：停止应用，复制该文件即可。

### 导入大小限制

导入文件上限为 10 MB，约合 500 份申请。这一限制来自 Next.js：由于 `src/proxy.ts` 在每个请求上运行，它会缓冲最大 [`experimental.proxyClientMaxBodySize`](https://nextjs.org/docs/app/api-reference/config/next-config-js/proxyClientMaxBodySize)（默认 10 MB）的请求体；更大的请求体会被截断，因此应用会直接拒绝。要接受更大的文件，请调高 `next.config.ts` 中的该选项以及 `src/lib/import-limits.ts` 中的 `IMPORT_MAX_BYTES`。在反向代理后面，代理自身的限制也会生效：使用 nginx 时，请调高 `client_max_body_size`（参见 wiki 中的[故障排查](https://github.com/AienTech/dossier/wiki/Troubleshooting)）。

## 求职助手

求职助手（`src/lib/agent`、`/agent` 界面以及设置 → 求职助手）在一个共享的每日计划上运行最多三个具名循环搜索，为新内容评分，并可以准备草稿。已禁用的搜索会计入三个搜索的存储上限，但不消耗来源请求：

- **`agent-scan`**（`run.ts`，在 `jobs.ts` 中以键 `agent` 定义）：处理一批，由 PostgreSQL 会话级 advisory lock 保护（在 SQLite 上则是一个进程操作一个文件、锁在进程内持有；`scan-lock.ts`）。其他 agent 锁是通过 `lockForTransaction()`（`src/lib/db-lock.ts`）获取的事务级 advisory lock，它在 SQLite 上不做任何事，因为那里的事务本来就是一次一个地执行。它会快照所有已启用的搜索和共享的来源配置，按保存顺序依次只请求每个搜索的第一页，并在个别来源失败后继续。它会丢弃找工作已经收藏、忽略或已申请过的职位描述，以及求职助手已经见过的内容（`newPostings()`，按来源加 id，或按 `agentDedupeKey()`——即去掉跟踪参数后的链接哈希，没有链接时用公司、标题和地点的哈希）。去重后的新职位描述会在各搜索之间轮转评分，每个搜索内部按最新优先，共用一个评分上限和自动草稿上限，而不是每个搜索各有一套上限。
  评分使用设置 → 评分中选择的服务商（`src/lib/scoring`，见[评分](#scoring)）。
- **`agent-draft`**（`draft.ts`，键为 `agent-candidate:<id>`）：生成一份草稿。候选会被认领（SCORED → DRAFTING → DRAFTED），因此不会重复生成；文档由 `src/lib/application-create.ts` 中的 `createApplicationFromDocuments()` 写入，新建申请也使用它。草稿为 `origin: AGENT`，并设置 `awaitingReview`，这会让它在获得批准之前不出现在申请列表、看板、仪表盘、收件箱和找工作里。
- **限制**（`runs.ts`）：持久化的 `agentRuns` 台账统计的是来源请求数，而不是批次或 Job 行（后者会被任务数据清扫删除）。**任意滚动 24 小时内最多 3 次来源请求**，包括尝试后失败的请求。准入会以原子方式为整个已启用的集合预留足够的槽位；只剩一个槽位时，包含两个搜索的批次会等待，而不是只运行其中一部分。派发时间戳会把槽位改记到实际尝试的时间。被中断的扫描会保守地保留每个已预留的槽位，即使并未发出，因为派发与持久化无法做到原子；对账会把它们的结果标记为中断。手动运行也要等上一次运行结束至少一小时后才能进行。AI 评估和草稿使用共享的 `agentMaxScores` 和 `agentMaxDrafts` 限制。
- **计划**（`schedule.ts`）：与每晚备份一样，是进程内的一个定时器，每 15 分钟检查一次，并在 `lastKnownTimeZone()` 中过了 `agentHour` 之后启动当天的批次，并在配额到期时额外唤醒一次。预算延迟可能会把实际的每日运行时间往后推，直到整个批次都能容纳。请只运行一个应用实例。启动时，停留在 DRAFTING 状态的候选会回到 SCORED。

循环搜索存储在 `AgentSearch` 中，通过 `src/lib/agent/searches.ts`（`listAgentSearches`、`saveAgentSearch`、`deleteAgentSearch`）操作。`src/lib/agent/search.ts` 与表单共享归一化后的输入 schema 和固定上限 3。设置页面使用经过认证的 Server Actions 来完成创建/编辑/重排/启停/删除；执行侧直接读取该集合，没有遗留的设置桥接。启停只按 ID 在共享的搜索写入锁下更新 `enabled`，并在启用时校验当前查询的国家，因此过期的标签页无法覆盖另一个标签页的名称、查询或顺序。编辑器中的显式保存仍会替换所提交的表单值；它们不是通用的编辑冲突合并。写入和导入会用事务级 advisory lock 将上限检查串行化；已禁用的搜索也计入。归属操作在读取前获取同一把锁，因此导入和清空无法在写入过程中删掉它外键指向的目标。`AgentCandidateSearch` 只关联保留下来的候选，带有不可变的名称快照和可为空的搜索链接，因此重命名或删除搜索不会改写历史。删除搜索会保留候选、申请和历史标签；删除候选会级联删除其归属。忽略候选会获取同一把锁并删除其归属，包括已删除搜索的标签。撤销会恢复候选的内容，而不是它旧有的标签。`attributeAgentCandidates()` 通过其事务检查资格，并把来源结果关联到既有候选（包括重叠的情况），而不存储原始结果页。之后彼此独立的找工作收藏或忽略操作不会抹掉历史候选标签。

备份/导出 schema **11** 包含 `agentSearches` 和 `agentCandidateSearches`，带有稳定的 ID、查询/顺序/启用状态以及历史标签（包括已删除搜索的标签）。导入 schema 1–10 时，会把有意义的 `agentQuery` 设置转换为“我的搜索”，与 SQL 迁移一样修补可选字段，而不会凭空编造过去的归属。SQL 在升级过程中完成该转换并移除该设置；导入 v8 时忽略 `agentQuery`。服务商凭据保持全局，除非在导出时明确要求，否则会被排除。`agentRuns` 台账属于安装本地，不包含在导出中，并在导入时保留，因此恢复不会重置配额。全部删除会连同搜索、候选和归属一起删除它。

每个搜索的历史记录报告的是**来源采集**，而不是成功的 AI 评估：找到/新增的计数在不同搜索之间可能重叠，并且早于批次去重/评分。一次完成的来源请求可以与模型失败并存；其批次结果会单独显示。候选归属在搜索重命名/删除后会保留历史名称，但忽略候选会移除它。渲染是只读的：在没有排队中或正在运行的扫描持有它们时，它会显示被中断的预留，而不获取执行锁、不改变台账；下一次扫描会在执行所有权下持久化对账结果。更广泛的“扫描与破坏性导入”生命周期竞态是既有问题，窄范围的归属锁并不能解决：导入/清空可能在批次进行中替换扫描输入。不要把该锁当作整个扫描生命周期的串行化。

端到端用例 `e2e/agent.spec.ts` 和 `e2e/agent-searches.spec.ts` 跑在模拟的 JSearch 和模拟 AI 上，后者按标题打分（`e2e/fake-ai.mts` 中的 `posting_score`）。它们覆盖多搜索的 CRUD、跨标签页的上限/过期错误、来源部分失败、共享的配额/评分限制、重命名/删除后的归属、v8 导出、移动端布局和无障碍。数据库测试覆盖迁移/引导、备份往返、排除/重叠、预留计数和计划延迟。不需要真实的来源或付费 AI 请求。

## 使用统计

使用统计是选择加入的。生产服务器会在登录后询问一次（`src/app/(app)/usage-ping-dialog.tsx`，由已登录布局在无人回答且未设置 `DOSSIER_TELEMETRY` 时显示），在得到肯定答复之前不会发送任何内容。同意之后，只要有人登录并在某天打开了页面，它就会向 `https://telemetry.dossier.aien.me/ping` 发送该安装的随机 ID 和版本号，每天一次（`src/lib/usage-ping.ts`，由已登录布局通过 `after()` 调用）。`DOSSIER_TELEMETRY=on` 或 `off` 可提前作答，只要设置就会优先生效。

答复内容、答复时间以及问题文本的版本分别是设置 `usagePingChoice`、`usagePingChoiceAt` 和 `usagePingChoiceText`；安装 ID 和上次统计的日期是 `usagePingId` 和 `usagePingDay`。导出会全部排除它们，导入则会保留（`src/lib/data-export.ts` 中的 `INSTALL_SETTINGS`）。回答“否”会删除该 ID。当问题文本变化时，调高 `USAGE_PING_TEXT_VERSION`，所有人都会被重新询问。开发服务器和测试从不询问或发送它（`NODE_ENV` 不是 `production`）。端到端运行采用的是生产构建：`resetData()` 回答“否”，`e2e/usage-ping.spec.ts` 会询问，而回答“是”会把数据发往模拟的职位来源（`DOSSIER_USAGE_PING_TEST_URL`），绝不会发往项目本身。

接收端是项目自有服务器上的一个小服务，不随应用一起发布。要修改使用统计发送的内容，必须同时修改该服务、wiki 中的[隐私](https://github.com/AienTech/dossier/wiki/Privacy)页面以及设置 → 关于。

## 公告

项目可以发布简短通知，例如安全修复，每个页面会以浮层卡片的形式显示它们（`src/app/(app)/announcement-notice.tsx`），一次一条，直到被关闭。侧边栏中的通知只用于更新提示。已登录布局会在页面加载后启动检查，复用本来就要读取的设置，因此在需要检查之前不会为页面增加开销（`src/lib/announcements/check.ts`）。下次何时询问由响应的 `Cache-Control` 决定，介于 1 小时到 7 天之间。

- **请求不包含关于该安装的任何信息，**只带 `User-Agent: Dossier`。哪些通知适用（版本范围、过期、已关闭）在安装端决定（`src/lib/announcements/visible.ts`）。
- **失败不会带来任何改变：**保留上一次成功的应答，既不显示也不记录任何内容。
- **通知是纯文本，**最多带一个可选链接，链接可以指向网络上的任何位置。除 `http` 或 `https` 之外的内容都会被丢弃，因为该链接会成为 `href`。这不是用于广告的渠道。

应答内容和已关闭通知的 ID 分别是设置 `announcementFeed` 和 `announcementsDismissed`，导出会排除它们，导入则会保留（`src/lib/data-export.ts` 中的 `INSTALL_SETTINGS`）。

后端是项目自有的服务，不随应用一起发布。`src/lib/announcements/api-v1.schema.json` 是其契约的副本，有一个测试会把它与应用实际读取的内容做比较，因此契约扩展时要更新该副本。API 只会扩展，所以应用会忽略它不认识的内容。

生产服务器会请求 `https://api.dossier.aien.me/v1`。开发服务器只在设置了 `DOSSIER_API_URL` 时请求，而且会在每个页面都请求，因此改动能立即显示，无需等待：第一次刷新发起请求，下一次刷新就能看到。要用本地后端副本试一下，就设置该变量，例如放在未被跟踪的 `compose.override.yml` 中。该变量不在 `.env.example` 或 `compose.production.yml` 中，因为运行镜像的人都不需要它。`e2e/announcements.spec.ts` 把它指向模拟的职位来源。
## 桌面应用

`desktop/` 是面向 Linux 和 Windows 的桌面应用，使用 Electron 构建。同一个下载包，两种模式，在首次启动时选择：**在我的服务器上**会在窗口中打开用户自己的 Dossier，**在这台电脑上**则由应用自己运行 Dossier。没有自动更新：用户需要从发布页面下载每个新版本。

它有自己的 `package.json` 和 `yarn.lock`，因此镜像不包含 Electron。

窗口没有系统自带的标题栏或菜单栏。`desktop/bar/` 是应用自己的顶栏，系统窗口按钮绘制在其上，页面是它下面的一个视图，因此任何服务器版本都不需要知道这个顶栏的存在。顶栏从页面的 `body` 取色（`bar-colors.ts`），并在页面加载和 `dossier_theme` Cookie 变化时重新读取。

“在这台电脑上”运行的是与镜像相同的独立服务器，跑在随应用一起分发的普通 Node 二进制文件上，使用用户应用文件夹中的 SQLite。因此不需要为 Electron 构建任何原生模块，Electron 升级也就不会被这类模块拖住——而 Chromium 的安全修复正是通过 Electron 更新引入的。`desktop/scripts/prepare-server.mjs` 为单个平台组装这套内容，会用固定的哈希校验每个下载；PDF 由应用自带的 Chromium 打印（`print-service.ts`、`src/lib/pdf/desktop-print.ts`）。服务器只监听 127.0.0.1。应用在首次启动时生成一个 secret，每次启动生成一个 token，并用该 token 自行登录（`src/lib/desktop.ts`）：没有密码，但登录页面保留，因此其他能访问该端口的程序也无法进入。

迁移不通过 Prisma 的工具运行（`server-tools/migrate.mjs`），而且**不在事务中运行**，因为 SQLite 在事务内会忽略迁移文件中的 `PRAGMA foreign_keys=OFF`，那样重建表就会删掉指向它的行。它会先复制数据库，并拒绝来自更新版本的数据库。

显示服务器的视图没有 preload，会被当作普通网页对待：其他站点和邮件会交给系统浏览器处理（`window-rules.ts`），页面除了为应用的“复制”按钮写入剪贴板之外，不能请求任何权限。只有应用自己的启动界面和顶栏才能使用 `preload.ts` 和 `bar-preload.ts` 中的小型 API。

<a name="tests-and-checks"></a>
## 测试与检查

测试使用 [Vitest](https://vitest.dev)，和其他一切一样在容器内运行：

```bash
docker/bin/yarn test          # run all tests once
docker/bin/yarn test:watch    # re-run tests on change
docker/bin/yarn test:coverage # run once with coverage (report in coverage/index.html)
docker/bin/yarn lint
docker/bin/yarn typecheck     # generates Next.js route types, then runs tsc
```

把测试放在它所覆盖的代码旁边。`*.test.ts` 文件在 Node 中运行（服务端代码、纯逻辑）；
`*.test.tsx` 文件在 jsdom 中运行，使用 [Testing Library](https://testing-library.com) 及其 `jest-dom` 匹配器（组件和 hooks）。
`*.db.test.ts` 文件针对真实的 Postgres 数据库运行：同一服务器上的 `dossier_test`（或 `TEST_DATABASE_URL`），每次运行开始时创建并迁移，每个测试会用 `src/test/db.ts` 中的 `resetDatabase()` 清空它。
它们拒绝在名称不以 `_test` 结尾的数据库上运行，因此你的开发数据绝不会被动到。
当 `DATABASE_URL` 是 SQLite 时，它们会针对同目录下在其名称后加上 `_test` 的文件运行（`file:/app/data/dev_test.db`）。

GitHub Actions（`.github/workflows/ci.yml`）在发布分支（`release/1.12.0`）上运行 lint、类型检查和带覆盖率的测试，数据库测试还会使用一个 Postgres 服务（之后在 SQLite 上再跑一遍这些测试）；触发时机是分支被推送时以及之后的每次推送，覆盖率会显示在 job 摘要中。对同一分支的较新推送会取消它所取代的那次运行。其他情况都不会运行它们：拉取请求不会被检查，所以在提拉取请求之前请自己跑一遍检查。公开仓库没有发布分支：在那里，`image.yml` 会在每次合并或发布到 `main` 之后运行同样的 job，然后再构建镜像。`vitest.config.mts` 中的覆盖率阈值是只升不降的：它们设在设定时覆盖率下方几个百分点的位置，如果覆盖率跌破这些阈值，CI 就会失败。添加测试时请调高它们。

### 端到端测试

`e2e/` 中的 [Playwright](https://playwright.dev) 测试会在无头 Chromium 中点击走完主要流程：登录、个人档案、主题构建器和 PDF、找一份工作并从中发起申请、新建申请、润色和撤销、申请邮件、看板与表格、仪表盘，以及导出、删除和导入。`e2e/accessibility.spec.ts` 会在每个界面及其打开的菜单和对话框上运行 [axe](https://github.com/dequelabs/axe-core)（不允许存在严重或致命的 WCAG 2.2 AA 违规），并检查键盘焦点的去向。它们针对生产构建运行，使用镜像所用的独立服务器，因此请先构建：

```bash
docker/bin/yarn build && docker/bin/yarn test:e2e
```

运行会在 3100 端口启动自己的服务器，使用单独的 `dossier_e2e` 数据库（启动过程中创建并迁移，在会改动数据的用例之前重置为演示数据）；在 3999 端口启动一个兼容 OpenAI 的模拟服务器（`e2e/fake-ai.mts`），用看似合理的输出回答每个 AI 任务；在 3998 端口启动模拟职位来源（`e2e/fake-jobs.mts`），应用通过仅供测试使用的变量 `DOSSIER_JOBS_TEST_BASE_URL` 访问它；在 3997 端口启动模拟 Google（`e2e/fake-google.mts`），用于登录、Gmail 和 Calendar（`DOSSIER_GOOGLE_TEST_BASE_URL`），只有在某个用例于设置 → Google 中输入 OAuth 客户端之后才会用到。每日更新检查会请求同一个模拟服务而不是 GitHub（`DOSSIER_UPDATES_TEST_BASE_URL`），它回答没有新版本发布，因此用例可以自己存下最新版本；Jev 也是如此（`DOSSIER_TYPESAFE_TEST_BASE_URL`），其回答由所问的问题生成。同一个模拟服务也回答项目后端的请求（`DOSSIER_API_URL`），在没有用例另行指定之前不返回任何通知。你的开发服务器和数据绝不会被触碰：测试会拒绝任何名称不以 `_e2e` 结尾的数据库。CI 在单独的 job 中运行它们，并把失败运行的报告保存为 artifact。

## 生产镜像

`Dockerfile` 的最后一个阶段是生产镜像（这里的 Compose 运行的是 `dev` 阶段）。它包含独立运行的 Next.js 服务器、用于生成 PDF 的 Playwright Chromium，以及用于迁移的 Prisma CLI；以 `node` 用户运行，并通过 `docker/start.sh` 启动：先执行 `prisma migrate deploy`，再运行种子（在构建时用 esbuild 编译），最后启动服务器。要在开发栈旁边构建并试用它：

```bash
docker build -t dossier:local .
DOSSIER_IMAGE=dossier:local DOSSIER_PORT=3300 docker compose -f compose.production.yml -p dossier-local up -d
```

在公开仓库中，`image.yml` 会在检查和端到端测试通过后，把 `main` 上每个提交的镜像推送到 `ghcr.io/<owner>/<repository>:<sha>`（小写）。此后打出发布标签（`v1.0.0`）时，该提交的镜像还会被同时打上对应版本号和 `latest`。

## 网站

`site/` 是项目的网站，使用纯 HTML、CSS 和少量 JavaScript。`site/build.sh` 会把它与 README 的截图（`.github/images/`）、应用的图标及其三种字体一起组装到 `_site/` 中，因此每种资源只有一份副本。要查看它，可用任意静态服务器托管 `_site/`，例如 `docker run --rm -p 8080:80 -v "$PWD/_site:/usr/share/nginx/html:ro" nginx:alpine`，然后打开 http://localhost:8080。公开仓库的 Pages workflow 会在这些内容于 `main` 上有任何变化时发布它，此外每天还会发布一次。README 的截图变化时，网站的截图也随之变化。

首屏按钮上方的数字是 Docker 镜像的下载量。GitHub 的 API 不提供 `ghcr.io` 的下载量，所以 `build.sh` 从软件包页面读取它（“Total downloads”下方数字的 `title`），向下取整后写入 `_site/index.html`。每日运行会保持它更新。如果页面无法读取（你处于离线状态，或 GitHub 改了标记结构），构建会打印警告并保留 `site/index.html` 中写死的下限值。时不时调高这个下限，如果警告持续出现，就更新 `build.sh` 中的 `sed`。

## 重置

```bash
docker compose down -v   # stops everything and deletes the database and node_modules volumes
```
