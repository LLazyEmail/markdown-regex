import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const load = createRequire(join(ROOT, "package.json"));
const TICK = String.fromCharCode(96);
const FENCE = TICK.repeat(3);

type Module = Record<string, unknown>;
type Target = {
  types: string;
  import: string;
  require: string;
  default: string;
  browser?: string;
};

const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
  name: string;
  exports: Record<string, Target>;
};

const entries = [
  { subpath: ".", file: "index" },
  { subpath: "./cleanup", file: "cleanup" },
  { subpath: "./frontmatter", file: "frontmatter" },
  { subpath: "./blocks", file: "blocks" },
  { subpath: "./email", file: "email" },
] as const;

const specifier = (subpath: string) =>
  subpath === "." ? pkg.name : pkg.name + subpath.slice(1);

const modules = new Map<string, { esm: Module; cjs: Module }>();

beforeAll(async () => {
  const missing = Object.values(pkg.exports).some((target) =>
    Object.values(target).some((path) => !existsSync(resolve(ROOT, path)))
  );
  if (missing) {
    execFileSync("pnpm", ["run", "build"], {
      cwd: ROOT,
      stdio: "pipe",
      timeout: 100_000,
    });
  }
  for (const entry of entries) {
    const target = pkg.exports[entry.subpath];
    const esm = (await import(
      pathToFileURL(resolve(ROOT, target.import)).href
    )) as Module;
    const cjs = load(resolve(ROOT, target.require)) as Module;
    modules.set(entry.subpath, { esm, cjs });
  }
}, 120_000);

function mod(subpath = ".", format: "esm" | "cjs" = "esm"): Module {
  const loaded = modules.get(subpath);
  if (!loaded) throw new Error("Entry point not loaded: " + subpath);
  return loaded[format];
}

function call<T>(subpath: string, name: string, ...args: unknown[]): T {
  return (mod(subpath)[name] as (...values: unknown[]) => T)(...args);
}

function regexes(format: "esm" | "cjs" = "esm"): [string, RegExp][] {
  const found: [string, RegExp][] = [];
  for (const { subpath } of entries) {
    for (const [name, value] of Object.entries(mod(subpath, format))) {
      if (name.startsWith("REGEXP_") || value instanceof RegExp) {
        found.push([specifier(subpath) + ":" + name, value as RegExp]);
      }
    }
  }
  return found;
}

function clone(re: RegExp, flags = re.flags): RegExp {
  return new RegExp(re.source, flags);
}

function scan(re: RegExp, input: string): { text: string; index: number }[] {
  const copy = clone(re);
  const found: { text: string; index: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = copy.exec(input)) !== null) {
    found.push({ text: match[0], index: match.index });
    if (!copy.global) break;
    // Avoid an infinite loop if a future pattern can match an empty string.
    if (match[0].length === 0) copy.lastIndex++;
  }
  return found;
}

function signature(value: unknown): unknown {
  if (value instanceof RegExp) {
    return { type: "regexp", source: value.source, flags: value.flags };
  }
  return typeof value === "function" ? "function" : value;
}

function signatures(m: Module): Record<string, unknown> {
  return Object.fromEntries(
    Object.keys(m)
      .sort()
      .map((key) => [key, signature(m[key])])
  );
}

describe("public API and subpath contract", () => {
  it("declares exactly the supported package entry points", () => {
    expect(Object.keys(pkg.exports).sort()).toEqual(
      entries.map((entry) => entry.subpath).sort()
    );
  });

  it.each(entries)(
    "$subpath exposes equivalent named ESM and CommonJS exports",
    ({ subpath, file }) => {
      const target = pkg.exports[subpath];
      expect(target.import).toBe("./dist/" + file + ".js");
      expect(target.require).toBe("./dist/" + file + ".cjs");
      expect(target.default).toBe(target.import);
      expect(target.types).toBe("./dist/" + file + ".d.ts");

      const esm = mod(subpath, "esm");
      const cjs = mod(subpath, "cjs");
      expect(Object.keys(esm).length).toBeGreaterThan(0);
      expect(Object.prototype.hasOwnProperty.call(esm, "default")).toBe(
        false
      );
      expect(signatures(cjs)).toEqual(signatures(esm));

      const declarations = readFileSync(resolve(ROOT, target.types), "utf8");
      for (const name of Object.keys(esm)) {
        expect(declarations, name).toContain(name);
      }
    }
  );

  it.each(["esm", "cjs"] as const)(
    "resolves public package specifiers through native Node %s loading",
    (format) => {
      const specs = entries.map((entry) => specifier(entry.subpath));
      const script =
        (format === "esm"
          ? "const get = async (s) => import(s);"
          : "const get = async (s) => require(s);") +
        [
          "(async () => {",
          "const out = {};",
          "for (const s of JSON.parse(process.argv[1])) {",
          "const m = await get(s);",
          "out[s] = Object.fromEntries(Object.keys(m).sort().map(k => {",
          "const v=m[k];",
          "return [k, v instanceof RegExp ? {type:'regexp',source:v.source,flags:v.flags} : typeof v === 'function' ? 'function' : v];",
          "}));",
          "}",
          "for (const s of ['markdown-regex/internal', 'markdown-regex/dist/index.js', 'markdown-regex/dist/index.cjs']) {",
          "try { await get(s); out[s] = 'unexpected access'; }",
          "catch (e) { out[s] = e.code; }",
          "}",
          "process.stdout.write(JSON.stringify(out));",
          "})().catch(e => { console.error(e); process.exitCode = 1; });",
        ].join("\n");
      const run = execFileSync(
        process.execPath,
        [
          ...(format === "esm" ? ["--input-type=module"] : []),
          "-e",
          script,
          JSON.stringify(specs),
        ],
        { cwd: ROOT, encoding: "utf8", timeout: 20_000 }
      );
      const actual = JSON.parse(run) as Record<string, unknown>;
      const expected: Record<string, unknown> = {};
      for (const entry of entries) {
        expected[specifier(entry.subpath)] = signatures(
          mod(entry.subpath, format)
        );
      }
      for (const path of [
        "markdown-regex/internal",
        "markdown-regex/dist/index.js",
        "markdown-regex/dist/index.cjs",
      ]) {
        expected[path] = "ERR_PACKAGE_PATH_NOT_EXPORTED";
      }
      expect(actual).toEqual(expected);
    }
  );

  it.each(["esm", "cjs"] as const)(
    "%s REGEXP exports are fresh RegExp instances with global matching",
    (format) => {
      const all = regexes(format);
      expect(all.length).toBeGreaterThanOrEqual(26);
      for (const [name, value] of all) {
        expect(value, name).toBeInstanceOf(RegExp);
        expect(value.global, name).toBe(true);
        expect(value.lastIndex, name).toBe(0);
      }
      expect(Object.keys(mod("./cleanup")).sort()).toEqual([
        "REGEXP_EMPTY_BLOCKQUOTE",
        "REGEXP_EMPTY_OL",
        "REGEXP_EMPTY_UL",
      ]);
      for (const [name, value] of Object.entries(mod("./cleanup"))) {
        expect(signature(value)).toEqual(signature(mod(".", format)[name]));
      }
    }
  );

  it("exposes the same root API from the browser build", () => {
    const browser = pkg.exports["."].browser;
    expect(browser).toBeDefined();
    const context: { MarkdownRegex?: Module } = {};
    runInNewContext(readFileSync(resolve(ROOT, browser!), "utf8"), context);
    const api = context.MarkdownRegex!;
    const normalized = Object.fromEntries(
      Object.keys(api)
        .sort()
        .map((key) => {
          const value = api[key] as RegExp;
          return [
            key,
            Object.prototype.toString.call(value) === "[object RegExp]"
              ? { type: "regexp", source: value.source, flags: value.flags }
              : signature(value),
          ];
        })
    );
    expect(normalized).toEqual(signatures(mod(".")));
  });

  it("creates independent factory copies that leave shared exports unchanged", () => {
    const factories: [string, string][] = [
      ["header", "REGEXP_HEADER"],
      ["link", "REGEXP_LINK"],
      ["image", "REGEXP_IMAGE"],
      ["strong", "REGEXP_STRONG"],
      ["italic", "REGEXP_ITALIC"],
      ["fencedCode", "REGEXP_FENCED_CODE"],
      ["ulList", "REGEXP_UL_LIST"],
      ["olList", "REGEXP_OL_LIST"],
    ];
    for (const format of ["esm", "cjs"] as const) {
      const api = mod(".", format);
      for (const [factory, name] of factories) {
        const make = api[factory] as () => RegExp;
        const first = make();
        const second = make();
        const shared = api[name] as RegExp;
        expect(first).toBeInstanceOf(RegExp);
        expect(first).not.toBe(second);
        expect(first).not.toBe(shared);
        expect(signature(first)).toEqual(signature(shared));
        first.lastIndex = 7;
        expect(second.lastIndex).toBe(0);
        expect(shared.lastIndex).toBe(0);
      }
    }
  });
});

describe("regex edge-case invariants", () => {
  it.each([
    ["empty", ""],
    ["spaces and tabs", "   \t  "],
    ["nonbreaking and Unicode spaces", "\u00a0\u2003"],
    ["plain Unicode", "Привіт, світе! 日本語 😀 e\u0301"],
  ])("does not invent Markdown in %s input", (_label, input) => {
    for (const [name, re] of regexes()) {
      expect(scan(re, input), name).toEqual([]);
    }
  });

  it.each([String.fromCharCode(10).repeat(3), String.fromCharCode(13, 10)])(
    "matches line separators %j without treating them as content",
    (input) => {
      for (const [name, re] of regexes()) {
        const found = scan(re, input);
        if (name.endsWith(":REGEXP_BR")) {
          expect(found).toEqual([{ text: input, index: 0 }]);
        } else {
          expect(found, name).toEqual([]);
        }
      }
    }
  );

  it.each(["Привіт", "日本語", "👩‍💻🚀", "e\u0301", "العربية"])(
    "preserves Unicode content %j across inline syntax",
    (text) => {
      const url = "https://example.com/україна";
      const cases: [string, string, string][] = [
        ["REGEXP_LINK", "[" + text + "](" + url + ")", text],
        ["REGEXP_IMAGE", "![" + text + "](" + url + ")", text],
        ["REGEXP_STRONG", "**" + text + "**", text],
        ["REGEXP_DEL", "~~" + text + "~~", text],
        ["REGEXP_CODE", TICK + text + TICK, text],
      ];
      for (const [name, input, captured] of cases) {
        const source = mod(".")[name] as RegExp;
        const match = clone(source).exec("😀 " + input + " 😀");
        expect(match, name).not.toBeNull();
        expect(match![0], name).toBe(input);
        expect(match![1], name).toBe(captured);
        expect(match!.index, name).toBe("😀 ".length);
        expect(
          ("😀 " + input + " 😀").slice(
            match!.index,
            match!.index + match![0].length
          )
        ).toBe(input);
      }
      expect(call(".", "extractHeaders", "# " + text)).toEqual([
        { level: 1, text },
      ]);
    }
  );

  it.each([
    ["LF", "\n"],
    ["CRLF", "\r\n"],
    ["CR", "\r"],
  ])(
    "extracts the same Unicode sections with %s endings",
    (_label, ending) => {
      const markdown = [
        "# Заголовок 😀",
        "[Київ](https://example.com)",
        "## Другий",
        "![Зображення](./image.png)",
      ].join(ending);
      expect(call(".", "extractHeaders", markdown)).toEqual([
        { level: 1, text: "Заголовок 😀" },
        { level: 2, text: "Другий" },
      ]);
      expect(call(".", "extractLinks", markdown)).toEqual([
        { text: "Київ", url: "https://example.com" },
        { text: "Зображення", url: "./image.png" },
      ]);
      const imagePattern = mod(".").REGEXP_IMAGE as RegExp;
      expect(scan(imagePattern, markdown).map((m) => m.text)).toEqual([
        "![Зображення](./image.png)",
      ]);
    }
  );

  it("advances global and sticky copies and resets after a failed match", () => {
    const corpus = [
      "# Title",
      "## Second",
      "### Third",
      "> quote",
      "-----",
      "* unordered",
      "1. ordered",
      FENCE + "ts\ncode\n" + FENCE,
      "<b>html</b>",
      "![image](./image.png)",
      "[link](https://example.com)",
      "**strong** ~~deleted~~ " + TICK + "code" + TICK,
      " *italic* ",
      ':"quoted":',
      "</blockquote><blockquote>",
      "</ol><ol></ul><ul>",
      ":::note\nbody\n:::",
      "",
      "end",
    ].join("\n");

    for (const [name, shared] of regexes()) {
      const matches = scan(shared, corpus);
      expect(
        matches.length,
        name + " should match the corpus"
      ).toBeGreaterThan(0);

      let end = 0;
      for (const match of matches) {
        expect(match.text.length, name).toBeGreaterThan(0);
        expect(match.index, name).toBeGreaterThanOrEqual(end);
        end = match.index + match.text.length;
        expect(corpus.slice(match.index, end), name).toBe(match.text);
      }

      const global = clone(shared);
      for (const match of matches) {
        const actual = global.exec(corpus);
        expect(actual?.[0], name).toBe(match.text);
        expect(global.lastIndex, name).toBe(match.index + match.text.length);
      }
      expect(global.exec(corpus), name).toBeNull();
      expect(global.lastIndex, name).toBe(0);

      const flags = shared.flags.replace("g", "") + "y";
      const sticky = clone(shared, flags);
      const first = matches[0];
      sticky.lastIndex = first.index;
      expect(sticky.exec(corpus)?.[0], name).toBe(first.text);
      expect(sticky.lastIndex, name).toBe(first.index + first.text.length);
      sticky.lastIndex = corpus.length;
      expect(sticky.exec(corpus), name).toBeNull();
      expect(sticky.lastIndex, name).toBe(0);
      expect(shared.lastIndex, name).toBe(0);
    }
  });

  it("returns repeatable extraction results and resets shared regex offsets", () => {
    const markdown = [
      "# Київ 😀",
      "[link](./page)",
      "![image](./image.png)",
      FENCE,
      "[hidden](./hidden)",
      FENCE,
    ].join(String.fromCharCode(10));
    const results: unknown[] = [];
    for (const format of ["esm", "cjs"] as const) {
      const extract = mod(".", format).extract as (input: string) => {
        headers: unknown[];
        links: unknown[];
      };
      const baseline = extract(markdown);
      expect(baseline.headers).toEqual([{ level: 1, text: "Київ 😀" }]);
      expect(baseline.links).toEqual([
        { text: "link", url: "./page" },
        { text: "image", url: "./image.png" },
      ]);
      for (const [name, re] of regexes(format)) {
        expect(re.lastIndex, name).toBe(0);
      }
      // Shared global patterns honor caller-supplied offsets; reset them
      // before reusing the same document.
      const link = mod(".", format).REGEXP_LINK as RegExp;
      try {
        link.lastIndex = markdown.length;
        expect(link.test(markdown)).toBe(false);
        expect(link.lastIndex).toBe(0);
      } finally {
        link.lastIndex = 0;
      }
      expect(extract(markdown)).toEqual(baseline);
      results.push(baseline);
    }
    expect(results[1]).toEqual(results[0]);
  });

  it.each(["", " \t\n", "😀 e\u0301"])(
    "subpath helpers preserve or safely handle simple input %j",
    (input) => {
      expect(call(".", "extractLinks", input)).toEqual([]);
      expect(call(".", "extractImages", input)).toEqual([]);
      expect(call(".", "extractHeaders", input)).toEqual([]);
      expect(call("./blocks", "extractCustomBlocks", input)).toEqual([]);
      expect(call("./email", "prepareForEmail", input)).toBe(input);
      expect(call("./frontmatter", "parseFrontmatter", input)).toEqual({
        data: null,
        content: input,
        hasFrontmatter: false,
      });
    }
  );
});

/*
 * Long-input safety checks run every regex exported by every public entry point
 * in an interruptible child process. The child timeout is deliberately generous:
 * these checks catch nontermination/catastrophic backtracking, not small timing
 * differences. They are a bounded smoke test, not a formal proof of linearity.
 *
 * REGEXP_INLINE_CODE on a long run of backticks and REGEXP_ITALIC on repeated
 * unmatched " *a" delimiters showed superlinear growth during local checks
 * (roughly 16x for a 4x input increase), as did, to a lesser extent,
 * REGEXP_CUSTOM_BLOCK with repeated unclosed openings and REGEXP_LINK with
 * repeated unclosed links. Keep shared input sizes bounded so these known cases
 * remain far below the CI timeout.
 */
const SHAPES = [
  "letters",
  "whitespace",
  "newlines",
  "brackets",
  "images",
  "links",
  "unfinishedLink",
  "stars",
  "underscores",
  "strong",
  "tildes",
  "backticks",
  "fenced",
  "html",
  "htmlQuote",
  "custom",
  "customRepeated",
  "cleanup",
  "quotes",
  "headers",
  "digits",
  "unicode",
  "hr",
  "italic",
];

const CHILD = [
  "const data=JSON.parse(require('fs').readFileSync(0,'utf8'));",
  "const tick=String.fromCharCode(96), nl=String.fromCharCode(10);",
  "let completed=0;",
  "for(const item of data.items){",

  "for(const shape of data.shapes){",
  "const n=data.n;const rep=s=>s.repeat(Math.ceil(n/s.length));",
  "let input;",
  "switch(shape){",
  "case 'letters':input=rep('a');break;",
  "case 'whitespace':input=rep(' \t');break;",
  "case 'newlines':input=rep(nl);break;",
  "case 'brackets':input=rep('[');break;",
  "case 'images':input=rep('![');break;",
  "case 'links':input=rep('[a](');break;",
  "case 'unfinishedLink':input='[a]('+rep('a');break;",
  "case 'stars':input=rep('*');break;",
  "case 'underscores':input=rep('_');break;",
  "case 'strong':input='**'+rep('a');break;",
  "case 'tildes':input=rep('~~');break;",
  "case 'backticks':input=rep(tick);break;",
  "case 'fenced':input=tick.repeat(3)+'ts'+nl+rep('a')+nl+'~~~';break;",
  "case 'html':input='<a '+rep('b ');break;",
  "case 'htmlQuote':input='<div attr='+String.fromCharCode(34)+rep('a');break;",
  "case 'custom':input=':::note'+nl+rep('a');break;",
  "case 'customRepeated':input=rep(':::note'+nl);break;",
  "case 'cleanup':input=rep('</ul>');break;",
  "case 'quotes':input=rep(':' + String.fromCharCode(34));break;",
  "case 'headers':input=rep('#');break;",
  "case 'digits':input=rep('1');break;",
  "case 'unicode':input=rep('🇺🇦😀');break;",
  "case 'hr':input=rep('-')+'!';break;",
  "case 'italic':input=rep(' *a');break;",
  "default:throw new Error('Unknown shape '+shape);",
  "}",
  "const re=new RegExp(item.source,item.flags);let m;",
  "process.stderr.write(item.name+' '+shape+nl);",
  "while((m=re.exec(input))!==null){",
  "if(m[0].length===0)throw new Error('Empty match: '+item.name);",
  "if(re.lastIndex!==m.index+m[0].length)throw new Error('Invalid offset: '+item.name);",
  "}",
  "if(re.global&&re.lastIndex!==0)throw new Error('Unreset offset: '+item.name);",
  "completed++;",
  "}",
  "}",
  "process.stdout.write(JSON.stringify({completed}));",
].join(String.fromCharCode(10));

describe("long-input regex safety", () => {
  it.each([2000, 16000])(
    "completes every pathological input of about %i characters for every public regex",
    (n) => {
      const all = regexes("cjs");
      expect(all.length).toBeGreaterThanOrEqual(26);
      const items = all.map(([name, re]) => ({
        name,
        source: re.source,
        flags: re.flags,
      }));
      const result = spawnSync(process.execPath, ["-e", CHILD], {
        input: JSON.stringify({ items, shapes: SHAPES, n }),
        encoding: "utf8",
        timeout: 30_000,
        killSignal: "SIGKILL",
        maxBuffer: 1024 * 1024,
      });
      const trace = (result.stderr || "")
        .trim()
        .split(String.fromCharCode(10))
        .slice(-3);
      expect(
        result.error,
        "Regex subprocess failed; last cases: " + trace.join(", ")
      ).toBeUndefined();
      expect(result.status, trace.join(", ")).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual({
        completed: items.length * SHAPES.length,
      });
    },
    60_000
  );
});
