<p align="center">
  <img src="src/app/icon.svg" alt="" width="80" height="80">
</p>

<h1 align="center">Dossier</h1>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  你的求职过程，运行在你自己的服务器上：一份个人档案，为每份职位准备定制简历和求职信，每个申请都从草稿一路跟踪到录用。
</p>

<p align="center">
  <a href="https://github.com/AienTech/dossier/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/AienTech/dossier?label=release"></a>
  <a href="https://github.com/AienTech/dossier/actions/workflows/image.yml"><img alt="CI" src="https://github.com/AienTech/dossier/actions/workflows/image.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="许可证：AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-blue"></a>
  <a href="https://github.com/AienTech/dossier/pkgs/container/dossier"><img alt="Docker 镜像：ghcr.io/aientech/dossier" src="https://img.shields.io/badge/image-ghcr.io%2Faientech%2Fdossier-2496ED?logo=docker&logoColor=white"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs">
  <img alt="PostgreSQL 18" src="https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white">
</p>

Dossier 把你的职业经历保存在一份个人档案里，并把它变成一份整洁的简历。对于你申请的每一份职位，它会阅读职位描述，展示你与它的匹配程度，并起草一份定制简历和求职信，其中只使用你个人档案中的事实。你在对话中打磨它们，下载为 PDF，并跟踪每个申请从草稿到录用。

它是给小服务器上的一个人用的：一个密码，你的数据存放在你自己的 PostgreSQL 数据库（或单个 SQLite 文件）中，以及一个由你选择的 AI 模型。这个模型可以是通过 Ollama 或 LM Studio 运行的本地模型，这样你的个人档案和文档都留在你自己的硬件上；也可以是一个托管模型（任何兼容 OpenAI 的 API、Anthropic 或 Mistral），那样它就会收到撰写时所依据的内容。[隐私](https://github.com/AienTech/dossier/wiki/Privacy)说明了哪些内容去了哪里。

**开始使用：** 花几分钟[在你的电脑上运行它](#run-it-on-your-computer)，或者把它[自托管](#self-hosting)到服务器上。[安装指南](https://github.com/AienTech/dossier/wiki)涵盖了所有方式：Docker（使用或不使用 Compose）、Node.js、普通 Ubuntu 服务器、CapRover、Coolify 和 Dokploy。

**或者下载桌面应用**，Windows 和 Linux 版本见[最新版本](https://github.com/AienTech/dossier/releases/latest)。它会在你的电脑上运行 Dossier，无需另外安装任何东西，也可以打开你自托管的 Dossier。参见[桌面应用](https://github.com/AienTech/dossier/wiki/Desktop-app)。

## 演示

![Dossier 使用中：仪表盘、在看板上拖动卡片、从粘贴的职位描述新建申请、在对话中打磨定制简历、求职信，以及切换简历主题](.github/images/demo.gif)

<sub>录制时使用演示数据（Jane Doe 是虚构的）和一台即时应答的替身 AI 服务器，以 1.2× 速度播放。使用真实模型时，阅读职位描述并撰写文档需要几秒到几分钟。</sub>

## 功能

- **个人档案：** 基本信息、技能与语言、工作经历与志愿服务、项目、教育、认证、出版物和推荐人，按你选择的顺序排列，并配有一个只统计个人档案真正需要内容的完整度计。项目（业余、开源、课程或论文作品）能在职位头衔还未能体现你的地方展示你的能力。认证会保留颁发机构、日期、凭证 ID 以及用于验证的链接。出版物按你自己的样式引用，支持粗体和斜体，并逐字出现在简历上。你也可以从已有的简历（PDF、Word 或 Markdown）开始填写。
- **基础简历：** 十二套主题和一个主题构建器，可实时预览并在服务器上打印为 PDF。可以复制主题，也可以把它们作为文件分享。
- **找工作：** 通过 JSearch（LinkedIn、Indeed 等）、Adzuna 或 FreeHire（公司招聘页面）搜索你所在城市附近或你选定的任何地方的职位描述。保存合适的，忽略其余的，对照你的个人档案给其中任意一条评分，并一键从某条职位描述发起一个申请。
- **初创公司：** 正在招聘的初创公司，来自 YC 初创公司的招聘帖和 Hacker News 每月一次的“Who is hiring?”主题帖，只保留在你居住地招聘、或从你所在国家远程招聘的那些，并按你的个人档案排名，同时附上每家公布的申请投递地址。Dossier 会礼貌地读取它们的网站，并遵守其 robots.txt。单击即可向其中一家发起申请；写给谁由你决定。
- **求职助手（可选）：** 最多保存三个有名字的搜索，并每天按顺序运行已启用的搜索。它会跳过你已经看过的内容，对照你的个人档案给新的职位描述评分，并把最好的留在求职助手界面，同时附上评分理由和找到它们的搜索。这些搜索共享一套时间安排、评分/起草上限，以及每滚动 24 小时三次首页来源请求的预算（失败的尝试也计入；整批任务会等到满足预算后才运行）。它也能准备定制草稿，等待你审核。它从不发送或投递。
- **新建申请：** 粘贴一条职位描述；Dossier 提取出细节和要求，与你的个人档案进行匹配，并按你选择的语气撰写定制简历和求职信。
- **绝不编造经历：** 草稿只使用你个人档案中的事实。职位描述要求、但你的个人档案里没有的内容会作为差距展示出来，而不会凭空编造。
- **打磨：** 在对话中提出修改要求，编辑或重新生成任何部分（求职信的每个部分也一样：发件人、日期、收件人、称呼和落款，都用信件本身的语言书写），撤销 AI 的修改或回到任何更早的版本，保存私人笔记。
- **发送：** 每个申请都配有一封邮件，发给职位描述指定的收件人，可直接复制或在你的邮件应用中打开，并附上可添加的简历和求职信 PDF。你可以像处理文档一样编辑、重写或打磨它。
- **MCP 连接器（可选）：** 从 Claude 中使用 Dossier，无论是在 claude.ai 上、在桌面应用和移动应用中，还是在 Claude 的命令行应用中，都使用你自己的 Claude 套餐；也可以从 n8n 等其他 MCP 应用中使用。Claude 可以搜索职位、对照你的个人档案给它们评分、读取你的个人档案和申请，并把它撰写的简历和求职信保存为草稿，且会像 Dossier 自己生成的内容一样经过检查。它从不发送或删除任何东西。如果没有 Dossier 自己的 AI 模型，**用 Claude 撰写**会把一条职位描述交给一个新的 Claude 对话。在设置 → MCP 连接器中开启（见[连接 Claude](https://github.com/AienTech/dossier/wiki/Connecting-Claude)）。
- **Gmail 和日历（可选）：** 连接你的 Google 账号，从你自己的地址发送申请并附上相关 PDF，在每个申请旁边查看雇主的回复，让 AI 阅读他们的要求并根据你的个人档案起草你的答复，提供你有空的面试时间，在仪表盘上查看本月和未来一周的安排，并让面试与 Google Calendar 双向保持同步。未经你确认，不会发送任何内容。在设置 → Google 中输入你的 Google OAuth 客户端即可完成设置，也可以使用 `DOSSIER_GOOGLE_CLIENT_ID` 和 `DOSSIER_GOOGLE_CLIENT_SECRET`（见[连接 Gmail 和日历](https://github.com/AienTech/dossier/wiki/Connecting-Gmail-and-Calendar)）。
- **跟踪：** 一个包含所有申请的看板和一个表格，以及一个仪表盘，其中有你的漏斗（最近 30 天、90 天或全部时间）、按周统计的图表、接下来值得关注的内容（包含即将到来的面试）和一个日历。
- **你的数据：** 将全部内容导出和导入为单个文件、每晚备份，以及“全部删除”。

## 截图

![仪表盘：你的漏斗、按周统计的图表和接下来值得关注的内容](.github/images/dashboard.png)

<table>
  <tr>
    <td width="50%"><img src=".github/images/application.png" alt="一个申请，带有定制简历和用于打磨它的对话"><br>一个申请：定制简历，以及用于打磨它的对话</td>
    <td width="50%"><img src=".github/images/new-application.png" alt="一个新建申请，展示个人档案如何匹配职位描述中的要求"><br>新建申请：你与职位描述的匹配程度</td>
  </tr>
  <tr>
    <td><img src=".github/images/applications.png" alt="申请看板，各列从草稿到录用"><br>所有申请都在一个看板上，从草稿到录用</td>
    <td><img src=".github/images/find-jobs.png" alt="找工作：个人档案所在城市附近的职位描述，其中一条已打开"><br>找工作，并从一条职位描述发起申请</td>
  </tr>
  <tr>
    <td><img src=".github/images/resume.png" alt="基础简历及其旁边的主题"><br>基础简历，带有十二套主题和一个主题构建器</td>
    <td><img src=".github/images/profile.png" alt="个人档案编辑器，包含各分区和完整度计"><br>一份个人档案，所有简历和求职信都源自它</td>
  </tr>
  <tr>
    <td><img src=".github/images/inbox.png" alt="收件箱：来自 Gmail 的雇主回复、每封回复要求什么，以及用于关联到某个申请的邮件"><br>来自 Gmail 的回复，由 AI 阅读，并附上它起草的答复</td>
    <td><img src=".github/images/calendar.png" alt="宽窗口下的仪表盘，日历位于卡片旁边：本月，以及未来一周，其中 Google Calendar 的事件里有一场面试"><br>仪表盘上的面试和 Google Calendar，保持同步</td>
  </tr>
</table>

<sub>截图展示的是演示数据：Jane Doe 是虚构的。</sub>

<a name="run-it-on-your-computer"></a>
## 在你的电脑上运行

你只需要 macOS 或 Windows 上的 [Docker Desktop](https://docs.docker.com/desktop/)，或者 Linux 上带 Compose 插件的 Docker Engine，以及约 2 GB 可用内存。在终端中运行这些命令：macOS 的终端、Linux，或 Windows 上的 WSL。

**1. 获取 Compose 文件**到一个单独的文件夹，并生成 Dossier 所需的密钥：

```bash
mkdir ~/dossier && cd ~/dossier
curl -fsSL -o compose.yml https://raw.githubusercontent.com/AienTech/dossier/main/compose.production.yml
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
echo "DOSSIER_SECRET=$(openssl rand -base64 32)" >> .env
```

**2. 选择你的密码。** 它会要求你输入两次，并打印出它的哈希，也就是以 `argon2id:` 开头的一行：

```bash
docker run --rm -it ghcr.io/aientech/dossier hash-password
```

用任意文本编辑器把那一行作为 `DOSSIER_PASSWORD=argon2id:…` 添加到 `.env`。Dossier 只保存哈希，从不保存密码。

**3. 启动它：**

```bash
docker compose up -d
```

首次启动会下载镜像（约 1.7 GB）并初始化数据库。打开 [http://localhost:3000](http://localhost:3000)，用你的密码登录，并在**设置 → AI 服务商**中选择一个 AI 模型（见[选择 AI 服务商](https://github.com/AienTech/dossier/wiki/Choosing-an-AI-provider)）。

`docker compose stop` 会停止它，`docker compose start` 会再次启动它，你的数据会保留。

**不使用数据库服务器：** Dossier 也可以把数据保存在一个 SQLite 文件中，全部放在一个容器里。把 `DATABASE_URL=file:/data/dossier.db` 放进 `.env`，然后单独运行镜像，并为 `/data` 挂载一个卷：

```bash
docker run -d --name dossier --env-file .env -v dossier-data:/data -p 127.0.0.1:3000:3000 ghcr.io/aientech/dossier
```

如果没有这个卷，下一次升级就会删除数据，容器在启动时会对此发出警告。要备份该文件，请停止容器，并把 `dossier.db` 从卷中复制出来。在共享服务器上，PostgreSQL 仍然是更好的选择；要在两者之间迁移，请在设置 → 你的数据中导出数据，然后在另一个环境中导入。它只能从你自己的电脑访问。[安装指南的 Docker Compose 页面](https://github.com/AienTech/dossier/wiki/Run-locally-with-Docker-Compose)还有更多内容：另一个端口、你的时区、升级以及如何移除它。

<a name="self-hosting"></a>
## 自托管

要把 Dossier 部署到服务器上、使用你自己的域名并启用 HTTPS，请按照[安装指南](https://github.com/AienTech/dossier/wiki#self-host-on-a-server)操作：一台普通的 Ubuntu 服务器搭配 Docker Compose 和 Caddy（或 Node.js，不使用 Docker），或者 CapRover、Coolify 或 Dokploy。请给服务器至少 2 个 vCPU 和 2 GB 内存（见[性能与容量规划](#performance-and-sizing)）。

## 文档

[wiki](https://github.com/AienTech/dossier/wiki)涵盖安装之后的事情：

- [选择 AI 服务商](https://github.com/AienTech/dossier/wiki/Choosing-an-AI-provider)：托管模型，或用 Ollama、LM Studio 运行的本地模型。
- [选择职位来源](https://github.com/AienTech/dossier/wiki/Choosing-a-job-source)：JSearch、Adzuna 或 FreeHire（以及一个面向德国的非官方来源），还有求职助手。
- [连接 Gmail 和日历](https://github.com/AienTech/dossier/wiki/Connecting-Gmail-and-Calendar)：你自己的 Google OAuth 客户端，一步步来。
- [连接 Claude](https://github.com/AienTech/dossier/wiki/Connecting-Claude)：MCP 连接器，在 Claude 的各应用中和命令行上。
- [备份与恢复](https://github.com/AienTech/dossier/wiki/Backups-and-restore)：导出、每晚备份和数据库转储。
- <a name="upgrading"></a>[升级](https://github.com/AienTech/dossier/wiki/Upgrading)到新版本。
- [故障排查](https://github.com/AienTech/dossier/wiki/Troubleshooting)：常见错误的含义，以及该怎么处理。
- [隐私](https://github.com/AienTech/dossier/wiki/Privacy)：哪些内容留在你的服务器上，哪些会离开。[PRIVACY.zh-CN.md](PRIVACY.zh-CN.md) 有详细说明。
- [环境变量](https://github.com/AienTech/dossier/wiki/Environment-variables)：服务器读取的每一项设置。

## 已知限制

- **仅支持桌面端：** 为笔记本电脑或台式机的浏览器设计，不适合手机。
- **单用户：** 一个密码和一份个人档案；没有账号体系。
- **中文界面：** 应用本身是中文的。文档可以用其他语言撰写；在 21 种内置语言中，标题、日期和语言水平也使用该语言，而在用 **其他语言…** 添加的语言中，这些内容保持英文。
- **单实例：** 每个数据库只运行一份应用。每晚备份、AI 作业队列和 PDF 浏览器都运行在应用的进程内。

<a name="performance-and-sizing"></a>
## 性能与容量规划

2026 年 9 月 28 日，在生产构建、容器限制为 2 个 vCPU 和 1 GB 的条件下测得：

- **PDF：** 基础简历渲染约需 0.25 秒，如果 Chromium 需要先启动（它在空闲五分钟后关闭），则约需 1 秒。同时渲染两个，其余的排队：一次请求六个可在 1.4 秒内完成。Dossier 最多使用约 520 MB（包括 Chromium），所以请给容器至少 768 MB。
- **界面：** 在演示数据十倍（90 个申请）的情况下，仪表盘和申请列表在 20–90 毫秒内响应，每个查询耗时都不到一毫秒。有 900 个申请时，最多约需 0.2 秒，主要是渲染；数据表已针对所接收的查询建立了索引。
- **交互**（更改状态、移动卡片、切换标签页、打开编辑器、输入、选择主题）在 32 毫秒内响应，在慢四倍的 CPU 上则在约 100 毫秒内响应。

## 安全

什么在保护你的数据、如何安全地运行 Dossier，以及如何报告问题：见 [SECURITY.zh-CN.md](SECURITY.zh-CN.md)。

## 开发

开发 Dossier 本身：见 [DEVELOPMENT.zh-CN.md](DEVELOPMENT.zh-CN.md)。

## 许可证

Dossier 是自由软件，采用 [GNU Affero General Public License v3.0](LICENSE) 许可。你可以使用、修改和分享它；如果你通过网络向他人运行修改后的版本，你必须向他们提供其源代码。
