import { WIKI, type Instruction } from "./instructions";

// The setup guide's job search step (E21-3): what kind of jobs, then the
// source for it, with how to get its free key. The Bundesagentur für Arbeit
// isn't here: it's unofficial, and chosen in Settings with its note.

export type JobKind = "tech" | "any" | "none";

export const JOB_KINDS: readonly { value: JobKind; name: string; description: string }[] = [
  { value: "tech", name: "以技术为主", description: "科技公司的软件、设计、数据等职位。无需密钥。" },
  { value: "any", name: "各类职位", description: "来自大型招聘网站的各个领域。需要一个免费密钥，申请只需几分钟。" },
  { value: "none", name: "暂时不用", description: "你将自己粘贴找到的职位。“找工作”会保持关闭，直到你在设置中选择来源。" },
];

export type JobChoice = {
  source: "FREEHIRE" | "ADZUNA" | "JSEARCH";
  kind: Exclude<JobKind, "none">;
  name: string;
  about: string;
  cost: string;
  steps: readonly Instruction[];
};

export const JOB_CHOICES: readonly JobChoice[] = [
  {
    source: "FREEHIRE",
    kind: "tech",
    name: "FreeHire",
    about: "直接从公司自己的招聘页面读取的职位，以技术为主，覆盖多数国家，并提供完整文本。",
    cost: "个人使用免费，无需密钥。",
    steps: [{ text: "点击下方的 **使用 FreeHire**，就这么简单。" }],
  },
  {
    source: "ADZUNA",
    kind: "any",
    name: "Adzuna",
    about: "Adzuna 在 19 个国家的职位索引。它提供每个职位的开头部分，其余由 Dossier 从职位页面读取。",
    cost: "免费密钥，无需信用卡。你的账户会显示允许的搜索次数。",
    steps: [
      {
        text: "注册为 Adzuna 开发者。表单会询问组织和网站：用途选 **个人求职**，并填写一个你自己的页面，例如 LinkedIn 主页。",
        link: { href: "https://developer.adzuna.com/signup", label: "Adzuna 注册页" },
      },
      { text: "你的账户会显示应用 ID 和密钥。把两者复制到下方。" },
    ],
  },
  {
    source: "JSEARCH",
    kind: "any",
    name: "JSearch",
    about: "通过 Google for Jobs 获取 LinkedIn、Indeed、Glassdoor 及公司网站的职位，覆盖多数国家。",
    cost: "免费套餐，每月少量搜索，无需信用卡。其页面会显示具体次数。",
    steps: [
      { text: "在 OpenWeb Ninja 的开发者门户注册，并选择 JSearch 的免费套餐。", link: { href: "https://app.openwebninja.com", label: "OpenWeb Ninja" } },
      { text: "复制 API 密钥并粘贴到下方。" },
    ],
  },
];

export const JOB_SOURCES_HELP = `${WIKI}/Choosing-a-job-source`;
