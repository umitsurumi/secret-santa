import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // 直接读取 process.env：prisma generate 在 postinstall/prebuild 中运行，
    // 此时 CI 可能尚未注入 DATABASE_URL，使用 env() 会阻断客户端生成。
    // 需要连接数据库的命令在 URL 为空时会给出明确的 Connection url is empty。
    url: process.env.DATABASE_URL ?? "",
  },
});
