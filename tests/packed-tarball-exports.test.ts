import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { isBuiltin } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ts from "typescript";

/**
 * Checks the package as consumers receive it: an actual npm tarball extracted
 * into a private temporary directory, without workspace dependencies.
 *
 * CI builds the package before running tests. If dist/ is absent, this suite
 * builds a private copy instead of modifying the shared checkout.
 */

interface Conditions {
  types: string;
  import: string;
  require: string;
  default: string;
  browser?: string;
}

interface Manifest {
  name: string;
  version: string;
  type: string;
  main: string;
  module: string;
  types: string;
  browser: string;
  exports: Record<string, Conditions>;
  files: string[];
  bin: Record<string, string>;
  dependencies?: Record<string, string>;
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENTRIES = [".", "./cleanup", "./frontmatter", "./blocks", "./email"];
const BLOCKED = [
  "package.json",
  "README.md",
  "dist/index.js",
  "dist/index.cjs",
  "dist/index.d.ts",
  "dist/index.global.js",
  "dist/cli.js",
  "dist/cleanup.js",
  "dist/frontmatter.cjs",
  "dist/blocks.d.ts",
  "dist/email.js",
  "src/index.ts",
  "packages/core/src/index.ts",
  "unknown",
];

function readManifest(dir: string): Manifest {
  return JSON.parse(
    readFileSync(join(dir, "package.json"), "utf8")
  ) as Manifest;
}

function specifier(key: string): string {
  return key === "." ? "markdown-regex" : "markdown-regex" + key.slice(1);
}

function stem(key: string): string {
  return key === "." ? "index" : key.slice(2);
}

function listFiles(dir: string, prefix = ""): string[] {
  const found: string[] = [];
  for (const name of readdirSync(join(dir, prefix))) {
    const rel = prefix ? prefix + "/" + name : name;
    if (lstatSync(join(dir, rel)).isDirectory()) {
      found.push(...listFiles(dir, rel));
    } else {
      found.push(rel);
    }
  }
  return found.sort();
}

type Snapshot = Record<
  string,
  { type: string; source?: string; flags?: string; value?: unknown }
>;

interface Loaded {
  exports: Snapshot;
  hasDefault: boolean;
}

describe("extracted npm tarball public exports", () => {
  let temp: string;
  let consumer: string;
  let installed: string;
  let pkg: Manifest;
  let files: string[];
  let esm: Record<string, Loaded>;
  let cjs: Record<string, Loaded>;
  let env: NodeJS.ProcessEnv;

  function node(args: string[], input?: string): string {
    return execFileSync(process.execPath, args, {
      cwd: consumer,
      env,
      input,
      encoding: "utf8",
      timeout: 60_000,
      maxBuffer: 10 * 1024 * 1024,
    });
  }

  function runConsumer<T>(file: string, code: string[]): T {
    const path = join(consumer, file);
    writeFileSync(path, code.join("\n") + "\n");
    return JSON.parse(node([path])) as T;
  }

  beforeAll(() => {
    temp = realpathSync(
      mkdtempSync(join(tmpdir(), "markdown-regex-tarball-"))
    );
    consumer = join(temp, "consumer");
    installed = join(consumer, "node_modules", "markdown-regex");
    const archives = join(temp, "archives");
    mkdirSync(installed, { recursive: true });
    mkdirSync(archives, { recursive: true });
    writeFileSync(
      join(consumer, "package.json"),
      JSON.stringify({
        name: "packed-consumer",
        private: true,
        type: "module",
      })
    );

    env = { ...process.env, npm_config_cache: join(temp, "npm-cache") };
    delete env.NODE_OPTIONS;
    delete env.NODE_PATH;

    const source = readManifest(ROOT);
    let packRoot = ROOT;
    if (!existsSync(join(ROOT, "dist"))) {
      packRoot = join(temp, "source");
      mkdirSync(packRoot);
      const copies = [
        "package.json",
        "tsconfig.json",
        "tsup.config.ts",
        ".npmignore",
        "src",
        ...source.files.filter((name) => name !== "dist"),
      ];
      for (const name of readdirSync(join(ROOT, "packages"))) {
        for (const child of ["src", "package.json", "tsconfig.json"]) {
          copies.push(join("packages", name, child));
        }
      }
      for (const name of copies) {
        if (!existsSync(join(ROOT, name))) continue;
        mkdirSync(dirname(join(packRoot, name)), { recursive: true });
        cpSync(join(ROOT, name), join(packRoot, name), { recursive: true });
      }
      symlinkSync(
        join(ROOT, "node_modules"),
        join(packRoot, "node_modules"),
        "dir"
      );
      const tsupDir = realpathSync(join(ROOT, "node_modules", "tsup"));
      const tsupManifest = JSON.parse(
        readFileSync(join(tsupDir, "package.json"), "utf8")
      ) as { bin: { tsup: string } };
      execFileSync(process.execPath, [join(tsupDir, tsupManifest.bin.tsup)], {
        cwd: packRoot,
        env,
        encoding: "utf8",
        timeout: 120_000,
      });
      chmodSync(join(packRoot, "dist", "cli.js"), 0o755);
    }

    // Do not run lifecycle scripts, which would rebuild the shared dist/.
    execFileSync(
      "npm",
      [
        "pack",
        "--offline",
        "--ignore-scripts",
        "--pack-destination",
        archives,
      ],
      {
        cwd: packRoot,
        env,
        encoding: "utf8",
        timeout: 120_000,
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    const generated = readdirSync(archives);
    expect(generated).toEqual([source.name + "-" + source.version + ".tgz"]);
    const archive = join(archives, generated[0]);
    const members = execFileSync("tar", ["-tzf", archive], {
      cwd: temp,
      encoding: "utf8",
    })
      .trim()
      .split(/\r?\n/);
    for (const member of members) {
      expect(member.startsWith("package/"), member).toBe(true);
      expect(member.split("/"), member).not.toContain("..");
    }
    execFileSync("tar", [
      "-xzf",
      archive,
      "-C",
      installed,
      "--strip-components=1",
    ]);
    pkg = readManifest(installed);
    files = listFiles(installed);

    const serialize = [
      "function snapshot(mod) {",
      "  const exports = {};",
      "  for (const key of Object.keys(mod).sort()) {",
      "    if (key === '__esModule' || key === 'default') continue;",
      "    const value = mod[key];",
      "    if (Object.prototype.toString.call(value) === '[object RegExp]') {",
      "      exports[key] = { type: 'regexp', source: value.source, flags: value.flags };",
      "    } else if (typeof value === 'function') {",
      "      exports[key] = { type: 'function' };",
      "    } else {",
      "      exports[key] = { type: 'value', value };",
      "    }",
      "  }",
      "  return { exports, hasDefault: 'default' in mod };",
      "}",
      "const out = {};",
      "const specs = " + JSON.stringify(ENTRIES.map(specifier)) + ";",
    ];
    esm = runConsumer("esm.mjs", [
      ...serialize,
      "for (const spec of specs) out[spec] = snapshot(await import(spec));",
      "console.log(JSON.stringify(out));",
    ]);
    cjs = runConsumer("cjs.cjs", [
      ...serialize,
      "for (const spec of specs) out[spec] = snapshot(require(spec));",
      "console.log(JSON.stringify(out));",
    ]);
  }, 120_000);

  afterAll(() => {
    if (temp) rmSync(temp, { recursive: true, force: true });
  });

  it("preserves the package identity and public manifest", () => {
    const source = readManifest(ROOT);
    expect(pkg.name).toBe("markdown-regex");
    expect(pkg.version).toBe(source.version);
    expect(pkg.type).toBe("module");
    expect(pkg.exports).toEqual(source.exports);
    expect(Object.keys(pkg.exports)).toEqual(ENTRIES);
    expect(pkg.main).toBe("./dist/index.cjs");
    expect(pkg.module).toBe("./dist/index.js");
    expect(pkg.types).toBe("./dist/index.d.ts");
    expect(pkg.browser).toBe("./dist/index.global.js");
    expect(Object.keys(pkg.dependencies ?? {})).toEqual([]);
  });

  it("ships every declared entry point", () => {
    const targets = new Set([
      pkg.main,
      pkg.module,
      pkg.types,
      pkg.browser,
      ...Object.values(pkg.bin),
      ...ENTRIES.flatMap((key) => Object.values(pkg.exports[key])),
    ]);
    for (const target of targets) {
      expect(target.startsWith("./dist/"), target).toBe(true);
      const absolute = resolve(installed, target);
      expect(absolute.startsWith(installed + sep), target).toBe(true);
      expect(files, target).toContain(target.slice(2));
      expect(readFileSync(absolute, "utf8").length, target).toBeGreaterThan(
        0
      );
    }
  });

  it("contains only publishable regular files", () => {
    for (const file of files) {
      expect(lstatSync(join(installed, file)).isFile(), file).toBe(true);
      const allowed =
        file === "package.json" ||
        pkg.files.some(
          (entry) => file === entry || file.startsWith(entry + "/")
        );
      expect(allowed, file).toBe(true);
    }
    expect(
      files.filter((file) =>
        /^(src|tests|packages|node_modules)\//.test(file)
      )
    ).toEqual([]);
    expect(readdirSync(join(consumer, "node_modules"))).toEqual([
      "markdown-regex",
    ]);
  });

  it.each(ENTRIES)(
    "%s exposes equivalent named exports through ESM and CJS",
    (key) => {
      const spec = specifier(key);
      expect(Object.keys(esm[spec].exports).length).toBeGreaterThan(0);
      expect(esm[spec].exports).toEqual(cjs[spec].exports);
      expect(esm[spec].hasDefault).toBe(false);
      expect(cjs[spec].hasDefault).toBe(false);

      const resolved = runConsumer<string>("resolve.cjs", [
        "console.log(JSON.stringify(require.resolve(" +
          JSON.stringify(spec) +
          ")));",
      ]);
      expect(resolved).toBe(resolve(installed, pkg.exports[key].require));
    }
  );

  it("resolves public ESM imports to the extracted package files", () => {
    // Mark each ESM entry in a separate copy to observe which file Node loads.
    const probe = join(temp, "resolution-probe");
    const copy = join(probe, "node_modules", "markdown-regex");
    cpSync(installed, copy, { recursive: true });
    const targets = ENTRIES.map((key) => pkg.exports[key].import);
    for (const target of targets) {
      writeFileSync(
        resolve(copy, target),
        "export const marker = " + JSON.stringify(target) + ";\n"
      );
    }
    const script = join(probe, "probe.mjs");
    writeFileSync(
      script,
      [
        "const specs = " + JSON.stringify(ENTRIES.map(specifier)) + ";",
        "const markers = [];",
        "for (const spec of specs) markers.push((await import(spec)).marker);",
        "console.log(JSON.stringify(markers));",
      ].join("\n")
    );
    expect(JSON.parse(node([script]))).toEqual(targets);
  });

  it.each(ENTRIES)("%s works as a browser script", (key) => {
    const relative =
      key === "." ? pkg.browser : "./dist/" + stem(key) + ".global.js";
    const context: Record<string, Record<string, unknown>> = {};
    runInNewContext(
      readFileSync(resolve(installed, relative), "utf8"),
      context
    );
    expect(context.MarkdownRegex).toBeDefined();
    expect(
      Object.keys(context.MarkdownRegex)
        .filter((name) => name !== "__esModule")
        .sort()
    ).toEqual(Object.keys(esm[specifier(key)].exports));
  });

  it.each(["mjs", "cjs"])(
    "runs the public API in a .%s consumer",
    (extension) => {
      const result = runConsumer<Record<string, unknown>>(
        "behavior." + extension,
        [
          extension === "mjs"
            ? "const load = (name) => import(name);"
            : "const load = async (name) => require(name);",
          "(async () => {",
          "  const root = await load('markdown-regex');",
          "  const cleanup = await load('markdown-regex/cleanup');",
          "  const frontmatter = await load('markdown-regex/frontmatter');",
          "  const blocks = await load('markdown-regex/blocks');",
          "  const email = await load('markdown-regex/email');",
          "  const fm = frontmatter.parseFrontmatter(['---', 'title: Packed', '---', 'Body'].join('\\n'));",
          "  console.log(JSON.stringify({",
          "    headers: root.extractHeaders('# Packed title'),",
          "    links: root.extractLinks('[site](https://example.com)'),",
          "    cleanup: '</ul><ul>'.replace(cleanup.REGEXP_EMPTY_UL, ''),",
          "    frontmatter: fm.data,",
          "    content: fm.content,",
          "    blocks: blocks.extractCustomBlocks([':::note', 'Inside', ':::'].join('\\n')).map((b) => [b.name, b.body]),",
          "    email: email.prepareForEmail('Body'),",
          "  }));",
          "})().catch((error) => { console.error(error); process.exitCode = 1; });",
        ]
      );
      expect(result).toEqual({
        headers: [{ level: 1, text: "Packed title" }],
        links: [{ text: "site", url: "https://example.com" }],
        cleanup: "",
        frontmatter: { title: "Packed" },
        content: "Body",
        blocks: [["note", "Inside"]],
        email: "Body",
      });
    }
  );

  it("blocks internal and undeclared paths for both ESM and CJS", () => {
    const result = runConsumer<Record<string, unknown>>("blocked.mjs", [
      "import { createRequire } from 'node:module';",
      "const require = createRequire(import.meta.url);",
      "const paths = " + JSON.stringify(BLOCKED) + ";",
      "const out = {};",
      "for (const path of paths) {",
      "  let imported = 'allowed';",
      "  let required = 'allowed';",
      "  try { await import('markdown-regex/' + path); }",
      "  catch (error) { imported = error.code ?? String(error); }",
      "  try { require('markdown-regex/' + path); }",
      "  catch (error) { required = error.code ?? String(error); }",
      "  out[path] = { imported, required };",
      "}",
      "console.log(JSON.stringify(out));",
    ]);
    // Existing files must still be rejected through the exports boundary.
    for (const path of BLOCKED.filter((path) => path.startsWith("dist/"))) {
      expect(files).toContain(path);
    }
    expect(result).toEqual(
      Object.fromEntries(
        BLOCKED.map((path) => [
          path,
          {
            imported: "ERR_PACKAGE_PATH_NOT_EXPORTED",
            required: "ERR_PACKAGE_PATH_NOT_EXPORTED",
          },
        ])
      )
    );
  });

  it("runs the CLI included in the tarball", () => {
    const cli = resolve(installed, pkg.bin["markdown-regex"]);
    expect(readFileSync(cli, "utf8").startsWith("#!/usr/bin/env node")).toBe(
      true
    );
    if (process.platform !== "win32") {
      expect(lstatSync(cli).mode & 0o111).toBe(0o111);
    }
    expect(JSON.parse(node([cli, "headers"], "# From tarball\n"))).toEqual([
      { level: 1, text: "From tarball" },
    ]);
  });

  it("ships self-contained bundles that need no workspace packages", () => {
    for (const file of files.filter((name) =>
      /^dist\/.*\.(js|cjs|d\.ts|d\.cts)$/.test(name)
    )) {
      const text = readFileSync(join(installed, file), "utf8");
      const { importedFiles } = ts.preProcessFile(text, true, true);
      for (const imported of importedFiles) {
        const name = imported.fileName;
        const builtin = isBuiltin(name);
        const relative = name.startsWith("./");
        expect(builtin || relative, file + " imports " + name).toBe(true);
        if (relative) {
          const target = resolve(dirname(join(installed, file)), name);
          expect(target.startsWith(installed + sep), target).toBe(true);
          const exists = [target, target + ".js", target + ".d.ts"].some(
            (candidate) => existsSync(candidate)
          );
          expect(exists, file + " imports " + name).toBe(true);
        }
      }
    }
  });

  function checkTypes(
    file: string,
    source: string,
    module: ts.ModuleKind,
    moduleResolution: ts.ModuleResolutionKind
  ) {
    const path = join(consumer, file);
    writeFileSync(path, source);
    const options: ts.CompilerOptions = {
      noEmit: true,
      strict: true,
      target: ts.ScriptTarget.ES2020,
      module,
      moduleResolution,
      types: [],
      skipLibCheck: false,
    };
    const program = ts.createProgram([path], options);
    const diagnostics = ts
      .getPreEmitDiagnostics(program)
      .map((diagnostic) => ({
        code: diagnostic.code,
        line:
          diagnostic.file && diagnostic.start !== undefined
            ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start)
                .line + 1
            : 0,
        message: ts.flattenDiagnosticMessageText(
          diagnostic.messageText,
          "\n"
        ),
      }));
    return { program, path, diagnostics };
  }

  it.each(["esm-nodenext", "esm-bundler", "cjs-nodenext"])(
    "type-checks all shipped declarations for %s consumers",
    (mode) => {
      const common = mode === "cjs-nodenext";
      const file = common
        ? "types.cts"
        : mode === "esm-bundler"
          ? "types.ts"
          : "types.mts";
      const lines: string[] = [];
      ENTRIES.forEach((key, i) => {
        const spec = JSON.stringify(specifier(key));
        const alias = "m" + i;
        if (common) {
          lines.push("import " + alias + " = require(" + spec + ");");
        } else {
          lines.push("import * as " + alias + " from " + spec + ";");
        }
        const names = Object.keys(esm[specifier(key)].exports)
          .map((name) => JSON.stringify(name))
          .join(" | ");
        lines.push(
          "type Assert" + i + "<T extends true> = T;",
          "type Equal" + i + "<A, B> =",
          "  (<T>() => T extends A ? 1 : 2) extends",
          "  (<T>() => T extends B ? 1 : 2) ? true : false;",
          "export type Check" + i + " = Assert" + i + "<Equal" + i + "<",
          "  Exclude<keyof typeof " +
            alias +
            ", '__esModule'>, " +
            names +
            ">>;"
        );
      });
      lines.push(
        "export const cleanup: RegExp = m1.REGEXP_EMPTY_UL;",
        "export const content: string = m2.parseFrontmatter('Body').content;",
        "export const blocks: ReturnType<typeof m3.extractCustomBlocks> = m3.extractCustomBlocks('');",
        "export const email: string = m4.prepareForEmail('Body');",
        "export const headers = m0.extractHeaders('# Title');"
      );
      const result = checkTypes(
        file,
        lines.join("\n"),
        mode === "esm-bundler"
          ? ts.ModuleKind.ESNext
          : ts.ModuleKind.NodeNext,
        mode === "esm-bundler"
          ? ts.ModuleResolutionKind.Bundler
          : ts.ModuleResolutionKind.NodeNext
      );
      expect(result.diagnostics).toEqual([]);

      const loaded = result.program
        .getSourceFiles()
        .map((sourceFile) => sourceFile.fileName)
        .filter((name) => /\/dist\/[^/]+\.d\.c?ts$/.test(name))
        .map((name) => resolve(name))
        .sort();
      expect(loaded).toEqual(
        ENTRIES.map((key) =>
          resolve(installed, pkg.exports[key].types)
        ).sort()
      );
      for (const key of ENTRIES) {
        expect(files).toContain("dist/" + stem(key) + ".d.cts");
      }
    },
    60_000
  );

  it("rejects TypeScript imports of unexported internal paths", () => {
    const source =
      BLOCKED.map(
        (path, i) =>
          "import * as internal" +
          i +
          " from " +
          JSON.stringify("markdown-regex/" + path) +
          ";"
      ).join("\n") + "\nexport {};\n";
    const result = checkTypes(
      "blocked.mts",
      source,
      ts.ModuleKind.NodeNext,
      ts.ModuleResolutionKind.NodeNext
    );
    expect(result.diagnostics.map((d) => d.line)).toEqual(
      BLOCKED.map((_, i) => i + 1)
    );
    // TS2307: cannot find module.
    for (const diagnostic of result.diagnostics) {
      expect(diagnostic.code, diagnostic.message).toBe(2307);
    }
  }, 60_000);
});
