import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  statSync,
  symlinkSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Packaging contract for the public `markdown-regex` package:
 * every `exports` entry points at real built files, ESM and CJS both load
 * the root and every subpath, the published tarball ships `dist/` only, and
 * the subpaths compose into a working multi-step pipeline.
 *
 * These tests deliberately do not assert on `REGEXP_FENCED_CODE.source` or
 * on CRLF closing fences, so they stay valid whichever of #483 / #485 lands
 * first.
 */

const ROOT = process.cwd();
const DIST = join(ROOT, "dist");
const require = createRequire(join(ROOT, "package.json"));

type ExportTarget = string | { [condition: string]: ExportTarget };

interface RootPackageJson {
  name: string;
  version: string;
  type: string;
  main: string;
  module: string;
  types: string;
  browser: string;
  exports: Record<string, ExportTarget>;
  files: string[];
  bin: Record<string, string>;
  engines: { node: string };
  sideEffects: boolean;
}

const pkg = JSON.parse(
  readFileSync(join(ROOT, "package.json"), "utf8")
) as RootPackageJson;

const SUBPATHS = [
  "./cleanup",
  "./frontmatter",
  "./blocks",
  "./email",
] as const;
const ENTRIES = [".", ...SUBPATHS] as const;

/** Public specifier for an exports key: "." -> "markdown-regex". */
function specifierFor(key: string): string {
  return key === "." ? pkg.name : pkg.name + key.slice(1);
}

function conditionsOf(key: string): Record<string, string> {
  const target = pkg.exports[key];
  if (typeof target === "string") return { default: target };
  const flat: Record<string, string> = {};
  for (const [cond, value] of Object.entries(target)) {
    if (typeof value === "string") flat[cond] = value;
  }
  return flat;
}

function isFile(rel: string): boolean {
  const abs = resolve(ROOT, rel);
  return existsSync(abs) && statSync(abs).isFile();
}

function ensureBuilt(): void {
  const missing = ENTRIES.flatMap((key) =>
    Object.values(conditionsOf(key)).filter((p) => !isFile(p))
  );
  if (missing.length > 0) {
    execFileSync("pnpm", ["run", "build"], { cwd: ROOT, stdio: "ignore" });
  }
}

function exportedNames(mod: Record<string, unknown>): string[] {
  return Object.keys(mod)
    .filter(
      (k) => k !== "__esModule" && k !== "default" && k !== "module.exports"
    )
    .sort();
}

const EXPECTED_EXPORTS: Record<string, string[]> = {
  ".": [
    "REGEXP_BLOCKQUOTE",
    "REGEXP_BR",
    "REGEXP_CODE",
    "REGEXP_DEL",
    "REGEXP_EMPTY_BLOCKQUOTE",
    "REGEXP_EMPTY_OL",
    "REGEXP_EMPTY_UL",
    "REGEXP_FENCED_CODE",
    "REGEXP_H2",
    "REGEXP_H3",
    "REGEXP_HEADER",
    "REGEXP_HR",
    "REGEXP_HTML",
    "REGEXP_IMAGE",
    "REGEXP_INLINE_CODE",
    "REGEXP_ITALIC",
    "REGEXP_LINK",
    "REGEXP_OL_LIST",
    "REGEXP_PARAGRAPH",
    "REGEXP_Q",
    "REGEXP_STRONG",
    "REGEXP_UL_LIST",
    "extract",
    "extractHeaders",
    "extractImages",
    "extractLinks",
    "fencedCode",
    "header",
    "image",
    "isParsable",
    "italic",
    "link",
    "olList",
    "strong",
    "ulList",
  ],
  "./cleanup": [
    "REGEXP_EMPTY_BLOCKQUOTE",
    "REGEXP_EMPTY_OL",
    "REGEXP_EMPTY_UL",
  ],
  "./frontmatter": ["parseFrontmatter"],
  "./blocks": [
    "REGEXP_CUSTOM_BLOCK",
    "clearBlockRules",
    "extractCustomBlocks",
    "listBlockRules",
    "registerBlockRule",
  ],
  "./email": ["EMAIL_PACKAGE_VERSION", "prepareForEmail"],
};

beforeAll(() => {
  ensureBuilt();
}, 120_000);

describe("package.json entry points", () => {
  it("is an ESM package named markdown-regex with the documented legacy fields", () => {
    expect(pkg.name).toBe("markdown-regex");
    expect(pkg.type).toBe("module");
    expect(pkg.main).toBe("./dist/index.cjs");
    expect(pkg.module).toBe("./dist/index.js");
    expect(pkg.types).toBe("./dist/index.d.ts");
    expect(pkg.browser).toBe("./dist/index.global.js");
    expect(pkg.sideEffects).toBe(false);
    expect(pkg.engines.node).toBe(">=20");
  });

  it("declares exactly the root and the four documented subpaths", () => {
    expect(Object.keys(pkg.exports).sort()).toEqual([
      ".",
      "./blocks",
      "./cleanup",
      "./email",
      "./frontmatter",
    ]);
  });

  it("maps import/require/default (and types) for every entry", () => {
    for (const key of ENTRIES) {
      const stem = key === "." ? "index" : key.slice(2);
      const conds = conditionsOf(key);
      expect(conds.types, `${key} types`).toBe(`./dist/${stem}.d.ts`);
      expect(conds.import, `${key} import`).toBe(`./dist/${stem}.js`);
      expect(conds.require, `${key} require`).toBe(`./dist/${stem}.cjs`);
      expect(conds.default, `${key} default`).toBe(`./dist/${stem}.js`);
    }
  });

  it("only the root entry has a browser condition", () => {
    expect(conditionsOf(".").browser).toBe("./dist/index.global.js");
    for (const key of SUBPATHS) {
      expect(conditionsOf(key).browser, key).toBeUndefined();
    }
  });

  it("exposes the CLI through bin", () => {
    expect(pkg.bin).toEqual({ "markdown-regex": "./dist/cli.js" });
    expect(isFile(pkg.bin["markdown-regex"])).toBe(true);
    expect(
      readFileSync(resolve(ROOT, pkg.bin["markdown-regex"]), "utf8")
    ).toMatch(/^#!\/usr\/bin\/env node/);
  });
});

describe("exports targets exist on disk after build", () => {
  it.each(ENTRIES)("%s: ESM, CJS and .d.ts targets are real files", (key) => {
    const conds = conditionsOf(key);
    for (const cond of ["types", "import", "require", "default"]) {
      expect(isFile(conds[cond]), `${key} -> ${cond} -> ${conds[cond]}`).toBe(
        true
      );
    }
  });

  it.each(ENTRIES)(
    "%s: ships .d.cts and source maps next to the entry",
    (key) => {
      const stem = key === "." ? "index" : key.slice(2);
      for (const suffix of [".d.cts", ".js.map", ".cjs.map", ".global.js"]) {
        expect(isFile(`dist/${stem}${suffix}`), `dist/${stem}${suffix}`).toBe(
          true
        );
      }
    }
  );

  it("legacy fields point at built files too", () => {
    for (const field of [pkg.main, pkg.module, pkg.types, pkg.browser]) {
      expect(isFile(field), field).toBe(true);
    }
  });

  it("ESM files use export syntax and CJS files use module.exports", () => {
    for (const key of ENTRIES) {
      const conds = conditionsOf(key);
      const esm = readFileSync(resolve(ROOT, conds.import), "utf8");
      const cjs = readFileSync(resolve(ROOT, conds.require), "utf8");
      expect(esm, conds.import).toMatch(/^export \{/m);
      expect(esm, conds.import).not.toMatch(/module\.exports/);
      expect(cjs, conds.require).toMatch(/module\.exports = __toCommonJS\(/);
    }
  });

  it("bundles the private @markdown-regex/* workspace packages", () => {
    for (const key of ENTRIES) {
      const conds = conditionsOf(key);
      for (const file of [conds.import, conds.require]) {
        const src = readFileSync(resolve(ROOT, file), "utf8");
        expect(src, file).not.toMatch(/from\s+["']@markdown-regex\//);
        expect(src, file).not.toMatch(/require\(["']@markdown-regex\//);
      }
    }
    for (const name of ["core", "frontmatter", "blocks", "email"]) {
      const ws = JSON.parse(
        readFileSync(join(ROOT, "packages", name, "package.json"), "utf8")
      ) as { private?: boolean };
      expect(ws.private, `packages/${name}`).toBe(true);
    }
  });
});

describe("declaration files", () => {
  it.each(ENTRIES)("%s: .d.ts declares every runtime export", (key) => {
    const dts = readFileSync(resolve(ROOT, conditionsOf(key).types), "utf8");
    const exportLines = dts.match(/^export \{[^}]*\}/gm) ?? [];
    const declared = new Set(
      exportLines.flatMap((line) =>
        line
          .replace(/^export \{/, "")
          .replace(/\}$/, "")
          .split(",")
          .map((s) => s.trim().replace(/^type /, ""))
          .filter(Boolean)
      )
    );
    for (const name of EXPECTED_EXPORTS[key]) {
      expect(declared.has(name), `${key} declares ${name}`).toBe(true);
    }
  });

  it("subpath .d.cts files are identical to their .d.ts files", () => {
    for (const key of SUBPATHS) {
      const stem = key.slice(2);
      expect(readFileSync(join(DIST, `${stem}.d.cts`), "utf8")).toBe(
        readFileSync(join(DIST, `${stem}.d.ts`), "utf8")
      );
    }
  });

  it("frontmatter and blocks declare their public types", () => {
    const fm = readFileSync(join(DIST, "frontmatter.d.ts"), "utf8");
    expect(fm).toMatch(/export type \{ FrontmatterResult \}/);
    const blocks = readFileSync(join(DIST, "blocks.d.ts"), "utf8");
    expect(blocks).toMatch(/export type \{ BlockRule, CustomBlock \}/);
  });
});

describe("Node resolution of the package specifiers", () => {
  it.each(ENTRIES)(
    "%s: import resolves to the ESM file, require to CJS",
    (key) => {
      const spec = specifierFor(key);
      const conds = conditionsOf(key);
      expect(import.meta.resolve(spec)).toBe(
        pathToFileURL(resolve(ROOT, conds.import)).href
      );
      expect(require.resolve(spec)).toBe(resolve(ROOT, conds.require));
    }
  );

  it("rejects unknown subpaths and markdown-regex/package.json", () => {
    expect(() => require.resolve("markdown-regex/package.json")).toThrow(
      expect.objectContaining({ code: "ERR_PACKAGE_PATH_NOT_EXPORTED" })
    );
    expect(() => require.resolve("markdown-regex/dist/index.js")).toThrow(
      expect.objectContaining({ code: "ERR_PACKAGE_PATH_NOT_EXPORTED" })
    );
    expect(() => require.resolve("markdown-regex/unknown")).toThrow(
      expect.objectContaining({ code: "ERR_PACKAGE_PATH_NOT_EXPORTED" })
    );
  });
});

describe("ESM import() and CJS require() load every entry", () => {
  it.each(ENTRIES)(
    "%s: ESM and CJS expose the same named exports",
    async (key) => {
      const spec = specifierFor(key);
      const esm = (await import(/* @vite-ignore */ spec)) as Record<
        string,
        unknown
      >;
      const cjs = require(spec) as Record<string, unknown>;
      expect(exportedNames(esm)).toEqual(EXPECTED_EXPORTS[key]);
      expect(exportedNames(cjs)).toEqual(EXPECTED_EXPORTS[key]);
      expect(esm.default).toBeUndefined();
      expect(cjs.__esModule).toBe(true);
    }
  );

  it.each(ENTRIES)(
    "%s: ESM and CJS export values behave the same",
    async (key) => {
      const spec = specifierFor(key);
      const esm = (await import(/* @vite-ignore */ spec)) as Record<
        string,
        unknown
      >;
      const cjs = require(spec) as Record<string, unknown>;
      for (const name of EXPECTED_EXPORTS[key]) {
        expect(typeof cjs[name], `${spec} ${name}`).toBe(typeof esm[name]);
        if (esm[name] instanceof RegExp) {
          expect((cjs[name] as RegExp).flags).toBe(esm[name].flags);
        }
      }
    }
  );

  it("the cleanup subpath exposes the same regex sources as the root", async () => {
    const root = (await import("markdown-regex")) as Record<string, RegExp>;
    const cleanup = (await import("markdown-regex/cleanup")) as Record<
      string,
      RegExp
    >;
    for (const name of EXPECTED_EXPORTS["./cleanup"]) {
      expect(cleanup[name].source).toBe(root[name].source);
      expect(cleanup[name].flags).toBe(root[name].flags);
    }
  });

  it("works when the package is installed under node_modules", async () => {
    // Simulate a consumer install: node_modules/markdown-regex -> repo root.
    const dir = mkdtempSync(join(tmpdir(), "markdown-regex-consumer-"));
    try {
      const { mkdirSync } = await import("node:fs");
      mkdirSync(join(dir, "node_modules"));
      symlinkSync(ROOT, join(dir, "node_modules", "markdown-regex"), "dir");

      const esmScript = ENTRIES.map(
        (key, i) =>
          `const m${i} = await import(${JSON.stringify(specifierFor(key))});` +
          `console.log(Object.keys(m${i}).filter((k) => k !== "default").sort().join(","));`
      ).join("\n");
      const esmOut = execFileSync(
        process.execPath,
        ["--input-type=module", "-e", esmScript],
        { cwd: dir, encoding: "utf8" }
      )
        .trim()
        .split("\n");

      const cjsScript = ENTRIES.map(
        (key, i) =>
          `const c${i} = require(${JSON.stringify(specifierFor(key))});` +
          `console.log(Object.keys(c${i}).filter((k) => k !== "__esModule").sort().join(","));`
      ).join("\n");
      const cjsOut = execFileSync(process.execPath, ["-e", cjsScript], {
        cwd: dir,
        encoding: "utf8",
      })
        .trim()
        .split("\n");

      ENTRIES.forEach((key, i) => {
        expect(esmOut[i], `ESM ${specifierFor(key)}`).toBe(
          EXPECTED_EXPORTS[key].join(",")
        );
        expect(cjsOut[i], `CJS ${specifierFor(key)}`).toBe(
          EXPECTED_EXPORTS[key].join(",")
        );
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("published tarball", () => {
  let packed: string[] = [];

  beforeAll(() => {
    const out = execFileSync("npm", ["pack", "--dry-run", "--json"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const parsed = JSON.parse(out) as { files: { path: string }[] }[];
    packed = parsed[0].files.map((f) => f.path).sort();
  }, 120_000);

  it("includes every file referenced by exports, legacy fields and bin", () => {
    const referenced = new Set<string>([
      pkg.main,
      pkg.module,
      pkg.types,
      pkg.browser,
      pkg.bin["markdown-regex"],
    ]);
    for (const key of ENTRIES) {
      for (const target of Object.values(conditionsOf(key))) {
        referenced.add(target);
      }
    }
    for (const file of referenced) {
      expect(packed, file).toContain(file.replace(/^\.\//, ""));
    }
  });

  it("includes the ESM, CJS, IIFE and declaration files for every entry", () => {
    for (const key of ENTRIES) {
      const stem = key === "." ? "index" : key.slice(2);
      for (const suffix of [".js", ".cjs", ".global.js", ".d.ts", ".d.cts"]) {
        expect(packed).toContain(`dist/${stem}${suffix}`);
      }
    }
    expect(packed).toContain("package.json");
    expect(packed).toContain("README.md");
    expect(packed).toContain("LICENSE");
  });

  it("ships only dist/ plus the allow-listed metadata files", () => {
    const allowedTop = new Set(pkg.files);
    for (const file of packed) {
      const top = file.split("/")[0];
      expect(
        allowedTop.has(top) || file === "package.json",
        `unexpected tarball entry ${file}`
      ).toBe(true);
    }
  });

  it("excludes tests/, examples/, src/, packages/, docs/ and fixtures/", () => {
    for (const dir of [
      "tests/",
      "examples/",
      "src/",
      "packages/",
      "docs/",
      "fixtures/",
      ".github/",
    ]) {
      expect(
        packed.filter((f) => f.startsWith(dir)),
        dir
      ).toEqual([]);
    }
  });

  it("the files allow-list does not include tests or examples", () => {
    expect(pkg.files).toContain("dist");
    expect(pkg.files).not.toContain("tests");
    expect(pkg.files).not.toContain("examples");
  });
});

describe("TypeScript resolution of subpaths", () => {
  const tsc = join(ROOT, "node_modules", "typescript", "bin", "tsc");

  /** Compile a virtual consumer file with tsc and return loaded dist/*.d.*ts. */
  function compileConsumer(
    file: string,
    text: string,
    args: string[]
  ): { files: string[]; errors: string } {
    const dir = mkdtempSync(join(tmpdir(), "markdown-regex-types-"));
    try {
      mkdirSync(join(dir, "node_modules", "@types"), { recursive: true });
      symlinkSync(ROOT, join(dir, "node_modules", "markdown-regex"), "dir");
      symlinkSync(
        join(ROOT, "node_modules", "@types", "node"),
        join(dir, "node_modules", "@types", "node"),
        "dir"
      );
      writeFileSync(join(dir, file), text);
      let errors = "";
      let out = "";
      try {
        out = execFileSync(
          process.execPath,
          [tsc, "--noEmit", "--strict", "--listFiles", ...args, file],
          { cwd: dir, encoding: "utf8" }
        );
      } catch (err) {
        const e = err as { stdout?: string; stderr?: string };
        out = e.stdout ?? "";
        errors = (e.stdout ?? "") + (e.stderr ?? "");
      }
      const files = out
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.startsWith(DIST + "/") && /\.d\.c?ts$/.test(l));
      return { files: [...new Set(files)].sort(), errors };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const esmSource =
    ENTRIES.map(
      (key, i) =>
        `import * as m${i} from ${JSON.stringify(specifierFor(key))};`
    ).join("\n") +
    `\nexport const all = [${ENTRIES.map((_, i) => `m${i}`).join(", ")}];\n`;
  const cjsSource =
    ENTRIES.map(
      (key, i) =>
        `import c${i} = require(${JSON.stringify(specifierFor(key))});`
    ).join("\n") + "\nexport = {};\n";

  const expected = ENTRIES.map((key) =>
    resolve(ROOT, conditionsOf(key).types)
  ).sort();

  it("ESM imports resolve to dist/*.d.ts under nodenext", () => {
    const { files, errors } = compileConsumer("esm.mts", esmSource, [
      "--module",
      "nodenext",
      "--moduleResolution",
      "nodenext",
    ]);
    expect(errors).toBe("");
    expect(files).toEqual(expected);
  }, 60_000);

  it("ESM imports resolve to dist/*.d.ts under bundler resolution", () => {
    const { files, errors } = compileConsumer("esm.ts", esmSource, [
      "--module",
      "esnext",
      "--moduleResolution",
      "bundler",
    ]);
    expect(errors).toBe("");
    expect(files).toEqual(expected);
  }, 60_000);

  it("CJS require() resolves to dist/*.d.ts under nodenext", () => {
    const { files, errors } = compileConsumer("cjs.cts", cjsSource, [
      "--module",
      "nodenext",
      "--moduleResolution",
      "nodenext",
      "--types",
      "node",
    ]);
    expect(errors).toBe("");
    expect(files).toEqual(expected);
  }, 60_000);

  it("legacy node10 resolution cannot resolve subpath types", () => {
    const { errors } = compileConsumer("legacy.ts", esmSource, [
      "--module",
      "commonjs",
      "--moduleResolution",
      "node10",
    ]);
    for (const key of SUBPATHS) {
      expect(errors).toContain(`Cannot find module '${specifierFor(key)}'`);
    }
  }, 60_000);
});

// ---------------------------------------------------------------------------
// End-to-end pipelines across subpaths, loaded from the built package.
// ---------------------------------------------------------------------------

interface FrontmatterResult {
  data: Record<string, unknown> | null;
  content: string;
  hasFrontmatter: boolean;
}
interface CustomBlock {
  name: string;
  body: string;
  raw: string;
  index: number;
}
interface ExtractResult {
  headers: { level: number; text: string }[];
  links: { text: string; url: string }[];
  bold: string[];
  blockquotes: string[];
  unorderedLists: string[];
  codeBlocks: { language: string; code: string }[];
}

const DOC = [
  "---",
  "title: Weekly digest",
  "draft: false",
  "tags:",
  "  - news",
  "  - dev",
  "---",
  "# Weekly digest",
  "",
  "> Intro quote with [home](https://example.com/home)",
  "",
  ":::note",
  "See [docs](https://example.com/docs) and **bold note**",
  ":::",
  "",
  "```js",
  "const sample = '[not a link](https://code.example)';",
  ":::fake",
  "inside code",
  ":::",
  "```",
  "",
  ":::tip",
  "Tip with [guide](https://example.com/guide)",
  ":::",
  "",
  "* item with [list link](https://example.com/list)",
  "",
].join("\n");

describe("multi-subpath pipeline (ESM)", () => {
  it("frontmatter -> blocks -> extract produces consistent results", async () => {
    const root = await import("markdown-regex");
    const { parseFrontmatter } = await import("markdown-regex/frontmatter");
    const { extractCustomBlocks, clearBlockRules } =
      await import("markdown-regex/blocks");
    clearBlockRules();

    const fm = parseFrontmatter(DOC) as FrontmatterResult;
    expect(fm.hasFrontmatter).toBe(true);
    expect(fm.data).toEqual({
      title: "Weekly digest",
      draft: false,
      tags: ["news", "dev"],
    });
    expect(fm.content.startsWith("# Weekly digest")).toBe(true);
    expect(fm.content).not.toContain("title: Weekly digest");

    const blocks = extractCustomBlocks(fm.content) as CustomBlock[];
    expect(blocks.map((b) => b.name)).toEqual(["note", "tip"]);
    expect(blocks[0].body).toBe(
      "See [docs](https://example.com/docs) and **bold note**"
    );

    const summary = root.extract(fm.content) as ExtractResult;
    expect(summary.headers).toEqual([{ level: 1, text: "Weekly digest" }]);
    expect(summary.links.map((l) => l.url)).toEqual([
      "https://example.com/home",
      "https://example.com/docs",
      "https://example.com/guide",
      "https://example.com/list",
    ]);
    expect(summary.codeBlocks).toHaveLength(1);
    expect(summary.codeBlocks[0].language).toBe("js");

    const linksByBlock = Object.fromEntries(
      blocks.map((b) => [
        b.name,
        root.extractLinks(b.body).map((l: { url: string }) => l.url),
      ])
    );
    expect(linksByBlock).toEqual({
      note: ["https://example.com/docs"],
      tip: ["https://example.com/guide"],
    });
  });

  it("block rules reorder blocks without changing their bodies", async () => {
    const { extractCustomBlocks, registerBlockRule, clearBlockRules } =
      await import("markdown-regex/blocks");
    const { parseFrontmatter } = await import("markdown-regex/frontmatter");
    const { content } = parseFrontmatter(DOC) as FrontmatterResult;
    try {
      registerBlockRule({ name: "tip", order: 1 });
      registerBlockRule({ name: "note", order: 2 });
      const ordered = extractCustomBlocks(content) as CustomBlock[];
      expect(ordered.map((b) => b.name)).toEqual(["tip", "note"]);
    } finally {
      clearBlockRules();
    }
    expect(
      (extractCustomBlocks(content) as CustomBlock[]).map((b) => b.name)
    ).toEqual(["note", "tip"]);
  });

  it("documents without frontmatter pass straight through to blocks and extract", async () => {
    const root = await import("markdown-regex");
    const { parseFrontmatter } = await import("markdown-regex/frontmatter");
    const { extractCustomBlocks } = await import("markdown-regex/blocks");
    const plain = "## Plain\n\n:::note\nBody [x](https://x.example)\n:::\n";
    const fm = parseFrontmatter(plain) as FrontmatterResult;
    expect(fm.hasFrontmatter).toBe(false);
    expect(fm.data).toBeNull();
    expect(fm.content).toBe(plain);
    const blocks = extractCustomBlocks(fm.content) as CustomBlock[];
    expect(blocks).toHaveLength(1);
    expect(root.extractLinks(blocks[0].body)).toEqual([
      { text: "x", url: "https://x.example" },
    ]);
    expect(root.extractHeaders(fm.content)).toEqual([
      { level: 2, text: "Plain" },
    ]);
  });

  it("cleanup patterns post-process rendered HTML and email stub is identity", async () => {
    const { REGEXP_EMPTY_UL, REGEXP_EMPTY_BLOCKQUOTE } =
      await import("markdown-regex/cleanup");
    const { prepareForEmail } = await import("markdown-regex/email");
    const { parseFrontmatter } = await import("markdown-regex/frontmatter");

    const html =
      "<ul><li>a</li></ul><ul></ul><blockquote>q</blockquote><blockquote></blockquote>";
    const cleaned = html
      .replace(REGEXP_EMPTY_UL, "")
      .replace(REGEXP_EMPTY_BLOCKQUOTE, "");
    expect(cleaned).toBe("<ul><li>a</li></ul><blockquote>q</blockquote>");

    const { content } = parseFrontmatter(DOC) as FrontmatterResult;
    expect(prepareForEmail(content)).toBe(content);
  });
});

describe("multi-subpath pipeline (CommonJS)", () => {
  it("require() of root, frontmatter and blocks composes the same way", () => {
    const root = require("markdown-regex") as {
      extract: (md: string) => ExtractResult;
      extractLinks: (md: string) => { text: string; url: string }[];
    };
    const { parseFrontmatter } = require("markdown-regex/frontmatter") as {
      parseFrontmatter: (md: string) => FrontmatterResult;
    };
    const { extractCustomBlocks, clearBlockRules } =
      require("markdown-regex/blocks") as {
        extractCustomBlocks: (md: string) => CustomBlock[];
        clearBlockRules: () => void;
      };
    const { REGEXP_EMPTY_OL } = require("markdown-regex/cleanup") as {
      REGEXP_EMPTY_OL: RegExp;
    };
    const { prepareForEmail } = require("markdown-regex/email") as {
      prepareForEmail: (md: string) => string;
    };
    clearBlockRules();

    const fm = parseFrontmatter(DOC);
    expect(fm.data?.title).toBe("Weekly digest");
    const blocks = extractCustomBlocks(fm.content);
    expect(blocks.map((b) => b.name)).toEqual(["note", "tip"]);
    expect(root.extract(fm.content).headers).toEqual([
      { level: 1, text: "Weekly digest" },
    ]);
    expect(
      blocks.flatMap((b) => root.extractLinks(b.body).map((l) => l.url))
    ).toEqual(["https://example.com/docs", "https://example.com/guide"]);
    expect("</ol><ol>".replace(REGEXP_EMPTY_OL, "")).toBe("");
    expect(prepareForEmail(fm.content)).toBe(fm.content);
  });

  it("ESM and CJS pipelines return identical JSON", async () => {
    const esmRoot = await import("markdown-regex");
    const esmFm = await import("markdown-regex/frontmatter");
    const esmBlocks = await import("markdown-regex/blocks");
    const run = (
      parse: (md: string) => FrontmatterResult,
      blocksOf: (md: string) => CustomBlock[],
      extractOf: (md: string) => ExtractResult
    ) => {
      const fm = parse(DOC);
      return JSON.stringify({
        data: fm.data,
        blocks: blocksOf(fm.content).map((b) => [b.name, b.body]),
        summary: extractOf(fm.content),
      });
    };
    const cjsRoot = require("markdown-regex");
    const cjsFm = require("markdown-regex/frontmatter");
    const cjsBlocks = require("markdown-regex/blocks");
    esmBlocks.clearBlockRules();
    cjsBlocks.clearBlockRules();
    expect(
      run(
        cjsFm.parseFrontmatter,
        cjsBlocks.extractCustomBlocks,
        cjsRoot.extract
      )
    ).toBe(
      run(
        esmFm.parseFrontmatter,
        esmBlocks.extractCustomBlocks,
        esmRoot.extract
      )
    );
  });
});
