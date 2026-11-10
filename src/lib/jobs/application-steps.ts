// The named steps of the new application flow's jobs (NEW-2, NEW-7), shared
// by the jobs that report them and the page that shows them.

export const READ_POSTING_STEPS = [
  "正在读取职位描述",
  "提取职位、公司和要求",
  "与你的档案对比",
] as const;

export const WRITE_DOCUMENTS_STEPS = ["定制你的简历", "撰写求职信", "保存申请"] as const;
