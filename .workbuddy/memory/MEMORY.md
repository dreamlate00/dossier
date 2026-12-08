# Dossier 项目长期约定

## 单元测试策略（用户明确要求，2026-12-07）
- 中文化提交导致组件单元测试大面积失败，用户已删除全部组件测试文件（`*.test.tsx` 及对应快照）并表示不再批量修复。
- 后续**不要一次性恢复或批量新增单元测试**。只有针对某个具体模块/功能确实需要时，才**逐个添加**测试文件。
- 保留的测试：`src/lib/**/*.test.ts`、`prisma/**/*.test.ts`、`*.db.test.ts` 与 `e2e/*.spec.ts`（约 225 个文件），不要动它们，除非用户点名。

## 本地运行（2026-12-07）
- 项目要求 Node 24：`src/lib/auth/password-hash.ts` 使用 `node:crypto` 的 `argon2`，Node 22 没有该 API；本机自带的 `better-sqlite3` 二进制也是为 Node 24 编译。
- 已下载 Node 24.23.0 到 `C:/Users/1024/.workbuddy/binaries/node/versions/node-v24.23.0-win-x64`；启动前把该目录放到 PATH 最前。
- 启动命令：在该 PATH 下运行 `./node_modules/.bin/next dev -H 127.0.0.1 -p 3000`。若旧 `.next` 触发安全删除守卫，先把 `.next` 改名或移走（例如移到 gitignore 的 `data/`）。
- `.env` 保持 SQLite 配置：`DATABASE_URL="file:D:/code/ai/dossier/data/dossier.db"`；登录密码见 `.env` 注释（dossier-dev）。

