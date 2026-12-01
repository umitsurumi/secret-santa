import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined;
};

let prismaClient: PrismaClient | undefined;

/**
 * 从连接串解析可选的 schema 查询参数，非法 URL 安全降级为 undefined
 */
function parseSchema(connectionString: string): string | undefined {
    try {
        const schema = new URL(connectionString).searchParams.get("schema");
        return schema?.trim() || undefined;
    } catch {
        return undefined;
    }
}

function createPrismaClient(): PrismaClient {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString?.trim()) {
        throw new Error(
            "缺少 DATABASE_URL 环境变量，请在 .env 中配置 PostgreSQL 连接串后再启动应用。"
        );
    }

    const schema = parseSchema(connectionString);
    const adapter = new PrismaPg(
        { connectionString },
        schema ? { schema } : undefined
    );

    return new PrismaClient({ adapter });
}

/**
 * 懒加载 Prisma 客户端：模块导入阶段不校验环境变量，仅在首次实际访问时创建
 */
function getPrismaClient(): PrismaClient {
    if (prismaClient) {
        return prismaClient;
    }

    prismaClient = globalForPrisma.prisma ?? createPrismaClient();

    if (process.env.NODE_ENV !== "production") {
        globalForPrisma.prisma = prismaClient;
    }

    return prismaClient;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
    get(_target, property) {
        const client = getPrismaClient();
        const value = Reflect.get(client, property);
        return typeof value === "function" ? value.bind(client) : value;
    },
});
