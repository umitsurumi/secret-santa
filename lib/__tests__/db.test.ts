import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { adapterConstructor, clientConstructor } = vi.hoisted(() => ({
    adapterConstructor: vi.fn(),
    clientConstructor: vi.fn(),
}));

vi.mock("@prisma/adapter-pg", () => ({
    PrismaPg: adapterConstructor,
}));

vi.mock("@/lib/generated/prisma/client", () => ({
    PrismaClient: clientConstructor,
}));

const ORIGINAL_DATABASE_URL = process.env.DATABASE_URL;

function clearGlobalPrismaCache() {
    delete (globalThis as Record<string, unknown>).prisma;
}

async function importDbModule() {
    vi.resetModules();
    return import("@/lib/db");
}

beforeEach(() => {
    adapterConstructor.mockReset();
    clientConstructor.mockReset();
    clientConstructor.mockImplementation(function () {
        return {
            activity: {
                findMany: vi.fn(),
            },
        };
    });
    clearGlobalPrismaCache();
    delete process.env.DATABASE_URL;
});

afterEach(() => {
    clearGlobalPrismaCache();
    if (ORIGINAL_DATABASE_URL === undefined) {
        delete process.env.DATABASE_URL;
    } else {
        process.env.DATABASE_URL = ORIGINAL_DATABASE_URL;
    }
});

describe("prisma lazy initialization", () => {
    it("imports without DATABASE_URL and does not create a client", async () => {
        await expect(importDbModule()).resolves.toBeDefined();
        expect(adapterConstructor).not.toHaveBeenCalled();
        expect(clientConstructor).not.toHaveBeenCalled();
    });

    it("throws a DATABASE_URL error on first property access", async () => {
        const { prisma } = await importDbModule();

        expect(() => prisma.activity).toThrow(/DATABASE_URL/);
    });

    it("treats a blank DATABASE_URL as missing", async () => {
        process.env.DATABASE_URL = "   ";

        const { prisma } = await importDbModule();

        expect(() => prisma.activity).toThrow(/DATABASE_URL/);
    });

    it("binds methods to the underlying client", async () => {
        process.env.DATABASE_URL =
            "postgresql://postgres:postgres@localhost:5432/secret_santa";

        const client = {
            $connect: vi.fn(function (this: unknown) {
                return this;
            }),
        };
        clientConstructor.mockImplementation(function () {
            return client;
        });

        const { prisma } = await importDbModule();
        const connect = prisma.$connect as unknown as () => unknown;

        expect(connect()).toBe(client);
    });
});

describe("PrismaPg schema option", () => {
    it("passes the schema query parameter as the adapter option", async () => {
        const connectionString =
            "postgresql://postgres:postgres@localhost:5432/secret_santa?schema=custom_schema";
        process.env.DATABASE_URL = connectionString;

        const { prisma } = await importDbModule();
        void prisma.activity;

        expect(adapterConstructor).toHaveBeenCalledTimes(1);
        expect(adapterConstructor).toHaveBeenCalledWith(
            { connectionString },
            { schema: "custom_schema" }
        );
        expect(clientConstructor).toHaveBeenCalledWith({
            adapter: expect.anything(),
        });
    });

    it("omits the adapter option when the URL has no schema parameter", async () => {
        const connectionString =
            "postgresql://postgres:postgres@localhost:5432/secret_santa";
        process.env.DATABASE_URL = connectionString;

        const { prisma } = await importDbModule();
        void prisma.activity;

        expect(adapterConstructor).toHaveBeenCalledWith(
            { connectionString },
            undefined
        );
    });

    it("falls back to the default schema for a malformed URL", async () => {
        const connectionString = "not a valid connection string";
        process.env.DATABASE_URL = connectionString;

        const { prisma } = await importDbModule();

        expect(() => prisma.activity).not.toThrow();
        expect(adapterConstructor).toHaveBeenCalledWith(
            { connectionString },
            undefined
        );
    });
});
