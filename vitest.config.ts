import "dotenv/config";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

// 单元测试不访问真实数据库；缺失 .env 时为 lib/db.ts 的环境变量校验提供占位连接串。
const databaseUrl =
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@localhost:5432/secret_santa";

export default defineConfig({
    resolve: {
        alias: {
            "@": rootDir,
        },
    },
    test: {
        environment: "node",
        env: {
            DATABASE_URL: databaseUrl,
        },
    },
});
