import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SOURCE_DIRS = ["app", "lib"];
const IGNORED_DIRS = new Set(["__tests__", "generated", "node_modules", ".next"]);
const RAW_SQL_PATTERN = /\$queryRaw|\$executeRaw|FOR\s+SHARE/i;

function collectSourceFiles(dir: string): string[] {
    const files: string[] = [];

    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (!IGNORED_DIRS.has(entry.name)) {
                files.push(...collectSourceFiles(join(dir, entry.name)));
            }
            continue;
        }

        if (
            /\.(ts|tsx)$/.test(entry.name) &&
            !/\.(test|spec)\.(ts|tsx)$/.test(entry.name)
        ) {
            files.push(join(dir, entry.name));
        }
    }

    return files;
}

describe("生产代码不使用原生 SQL", () => {
    it("app 与 lib 中不存在 $queryRaw / $executeRaw / FOR SHARE", () => {
        const offenders = SOURCE_DIRS.flatMap((dir) =>
            collectSourceFiles(join(ROOT, dir))
        ).flatMap((file) => {
            const matchedLines = readFileSync(file, "utf8")
                .split("\n")
                .map((line, index) => ({ line, number: index + 1 }))
                .filter(({ line }) => RAW_SQL_PATTERN.test(line));

            return matchedLines.map(
                ({ line, number }) =>
                    `${file.slice(ROOT.length + 1)}:${number}: ${line.trim()}`
            );
        });

        expect(offenders).toEqual([]);
    });
});
