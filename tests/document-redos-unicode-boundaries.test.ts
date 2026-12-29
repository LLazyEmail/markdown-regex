import { describe, expect, it } from "vitest";
import {
  REGEXP_HTML,
  REGEXP_HR,
  REGEXP_INLINE_CODE,
  REGEXP_Q,
  extract,
  extractHeaders,
  extractImages,
  extractLinks,
} from "../src/index";
import { extractCustomBlocks } from "../src/blocks";
import { parseFrontmatter } from "../src/frontmatter";

/**
 * Document-level tests for long malformed input and multilingual content.
 * Timeouts only stop runaway processing; they are not performance benchmarks.
 */
const T = String.fromCharCode(96);
const F = T.repeat(3);
const GENEROUS_TIMEOUT = 30_000;

const multilingual = [
  { label: "Ukrainian", text: "Ґанок, єдність, Україна, їжак", lang: "uk" },
  {
    label: "Russian Cyrillic",
    text: "Съешь ещё этих мягких булок",
    lang: "ru",
  },
  { label: "Japanese", text: "日本語のテキストとひらがな", lang: "ja" },
  { label: "Chinese", text: "简体中文与繁體中文", lang: "zh" },
  { label: "Korean", text: "한국어 문서", lang: "ko" },
  {
    label: "combined emoji",
    text: "👩‍💻 🇺🇦 👍🏽 1️⃣ 🏳️‍🌈",
    lang: "emoji",
  },
  { label: "supplementary planes", text: "𠮷野家 𝔘𝔫𝔦𝔠𝔬𝔡𝔢", lang: "astral" },
];

describe("document extraction with long repeated delimiters", () => {
  const adversarial: [string, (n: number) => string][] = [
    [
      "repeated opening link and image brackets",
      (n) => "[".repeat(n) + "![".repeat(n),
    ],
    [
      "an unfinished link destination filled with backslashes",
      (n) => "[Київ](" + "\\".repeat(n * 4),
    ],
    [
      "an unclosed quoted HTML attribute",
      (n) => '<div title="' + "東京 ".repeat(n),
    ],
    [
      "repeated incomplete HTML tags",
      (n) => "</".repeat(n * 2) + "<div".repeat(n),
    ],
    [
      "unmatched strikethrough and emphasis markers",
      (n) => "~~" + "한국어".repeat(n) + " __",
    ],
    [
      "an unclosed code fence with mismatched closing markers",
      (n) => F + "md\r\n" + ("~~~\r\n" + T + T + "\r\n").repeat(n),
    ],
    [
      "long runs of zero-width characters and punctuation",
      (n) => "\u200b:*~[]<>".repeat(n),
    ],
    [
      "mixed line endings and invalid headings",
      (n) => "\r\n\r\n#########".repeat(n),
    ],
  ];

  it.each(adversarial)(
    "still extracts a following heading after %s",
    (_label, makeInput) => {
      const input = makeInput(1500) + "\n\n# Відновлення 日本語 🇺🇦\n";
      const result = extract(input);
      expect(result.headers).toContainEqual({
        level: 1,
        text: "Відновлення 日本語 🇺🇦",
      });
      expect(extractHeaders(input)).toEqual(result.headers);
      expect(extractLinks(input)).toEqual(result.links);
      expect(extractImages(input)).toEqual(result.images);
      expect(extract(input)).toEqual(result);
    },
    GENEROUS_TIMEOUT
  );

  it(
    "extracts every valid link from many malformed neighboring links",
    () => {
      const count = 1200;
      const input = Array.from(
        { length: count },
        (_, i) =>
          "[broken" +
          i +
          " [ліміт] [ok" +
          i +
          "](https://example.com/" +
          i +
          ")"
      ).join("\n");
      const links = extractLinks(input);
      expect(links).toHaveLength(count);
      expect(links[0]).toEqual({
        text: "ok0",
        url: "https://example.com/0",
      });
      expect(links[count - 1]).toEqual({
        text: "ok" + (count - 1),
        url: "https://example.com/" + (count - 1),
      });
    },
    GENEROUS_TIMEOUT
  );

  it(
    "leaves unterminated frontmatter unchanged after many near-closing lines",
    () => {
      const input =
        "---\r\n" +
        "title: Київ\r\n" +
        "-- \r\n----\r\n---x\r\n".repeat(2000);
      expect(parseFrontmatter(input)).toEqual({
        data: null,
        content: input,
        hasFrontmatter: false,
      });
    },
    GENEROUS_TIMEOUT
  );

  it(
    "reads a long frontmatter value containing repeated colons and quotes",
    () => {
      const value = "Київ:日本語'😀".repeat(1500);
      const input = ["---", "value: " + value, "---", "# body"].join("\n");
      expect(parseFrontmatter(input)).toEqual({
        data: { value },
        content: "# body",
        hasFrontmatter: true,
      });
    },
    GENEROUS_TIMEOUT
  );

  it(
    "ignores many unclosed custom blocks and reads many closed ones",
    () => {
      expect(extractCustomBlocks(":::note\r\nтекст\r\n".repeat(800))).toEqual(
        []
      );

      const closed = Array.from({ length: 300 }, (_, i) =>
        [":::note", "項目 " + i, ":::"].join("\n")
      ).join("\n");
      const blocks = extractCustomBlocks(closed);
      expect(blocks).toHaveLength(300);
      expect(blocks[299]).toMatchObject({
        name: "note",
        body: "項目 299",
      });
    },
    GENEROUS_TIMEOUT
  );

  it(
    "matches long HTML tags and custom quotes only when they are closed",
    () => {
      const text = "Україна 中文 😀 ".repeat(1000);
      const tag = '<span title="' + text + '">';
      expect([...tag.matchAll(REGEXP_HTML)].map((m) => m[0])).toEqual([tag]);
      expect([...tag.slice(0, -1).matchAll(REGEXP_HTML)]).toEqual([]);

      const quote = ':"' + text + '":';
      expect([...quote.matchAll(REGEXP_Q)].map((m) => m[1])).toEqual([text]);
      expect([...quote.slice(0, -1).matchAll(REGEXP_Q)]).toEqual([]);
    },
    GENEROUS_TIMEOUT
  );
});

describe("multilingual document extraction", () => {
  it.each(multilingual)(
    "preserves $label text across blocks and hides code-only markup",
    ({ text, lang }) => {
      const url =
        "https://example.com/" + lang + "?q=" + encodeURIComponent(text);
      const hidden = "[hidden " + text + "](https://hidden.example)";
      const input = [
        "# " + text,
        "",
        "__" + text + "__",
        "~~" + text + "~~",
        " *" + text + "* ",
        "> " + text,
        "* " + text,
        "1. " + text,
        "[" + text + "](" + url + ")",
        "![" + text + "](./" + lang + ".png)",
        '<span title="' + text + '">' + text + "</span>",
        T + hidden + T,
        "",
        "~~~~md",
        hidden,
        "# " + text,
        "~~~~",
      ].join("\n");
      const result = extract(input);

      expect(result.headers).toEqual([{ level: 1, text }]);
      expect(result.bold).toEqual([text]);
      expect(result.strikethrough).toEqual([text]);
      expect(result.italic).toEqual([text]);
      expect(result.blockquotes).toEqual([" " + text]);
      expect(result.unorderedLists).toEqual([" " + text]);
      expect(result.orderedLists).toEqual([" " + text]);
      expect(result.links).toEqual([
        { text, url },
        { text, url: "./" + lang + ".png" },
      ]);
      expect(result.images).toEqual([
        { alt: text, url: "./" + lang + ".png" },
      ]);
      expect(result.inlineCode).toEqual([hidden]);
      expect(result.codeBlocks).toEqual([
        { language: "md", code: hidden + "\n# " + text },
      ]);
      expect(result.html).toEqual(['<span title="' + text + '">', "</span>"]);
    }
  );

  it.each(multilingual)(
    "preserves $label metadata and custom blocks through UTF-8",
    ({ text, lang }) => {
      const block = [":::section", text, "# " + text, ":::"].join("\r\n");
      const prefix = "😀 " + text + "\r\n";
      const body = prefix + block + "\r\n";
      const input =
        [
          "---",
          'title: "' + text + '"',
          "locale:",
          "  " + lang + ": " + text,
          "tags: [" + text + ", " + lang + "]",
          "---",
          "",
        ].join("\r\n") + body;

      const decoded = Buffer.from(input, "utf8").toString("utf8");
      const parsed = parseFrontmatter(decoded);
      expect(parsed).toEqual({
        hasFrontmatter: true,
        data: {
          title: text,
          locale: { [lang]: text },
          tags: [...text.split(",").map((part) => part.trim()), lang],
        },
        content: body,
      });
      expect(extractCustomBlocks(parsed.content)).toEqual([
        {
          name: "section",
          body: text + "\r\n# " + text,
          raw: block,
          index: prefix.length,
        },
      ]);
    }
  );

  it("keeps composed and decomposed text distinct", () => {
    const composed = "Їжак й кавé".normalize("NFC");
    const decomposed = composed.normalize("NFD");
    expect(decomposed).not.toBe(composed);

    const result = extract(
      ["# " + composed, "# " + decomposed, T + decomposed + T].join("\n")
    );
    expect(result.headers).toEqual([
      { level: 1, text: composed },
      { level: 1, text: decomposed },
    ]);
    expect(result.inlineCode).toEqual([decomposed]);
  });

  it("preserves bidirectional text and directional control characters", () => {
    const text = "\u2067العربية\u2069 \u2066Київ\u2069 עברית";
    const result = extract("# " + text + "\n[" + text + "](./rtl)");
    expect(result.headers).toEqual([{ level: 1, text }]);
    expect(result.links).toEqual([{ text, url: "./rtl" }]);
  });
});

describe("invisible characters and Unicode whitespace", () => {
  it.each([
    ["zero-width space", "\u200b"],
    ["zero-width non-joiner", "\u200c"],
    ["zero-width joiner", "\u200d"],
    ["word joiner", "\u2060"],
  ])(
    "preserves a %s inside content without using it as heading whitespace",
    (_name, ch) => {
      const text = "м" + ch + "я" + ch + "👩";
      const result = extract(
        ["# " + text, "#" + ch + "not a heading", T + text + T].join("\r\n")
      );
      expect(result.headers).toEqual([{ level: 1, text }]);
      expect(result.inlineCode).toEqual([text]);
    }
  );

  it.each([
    ["non-breaking space", "\u00a0"],
    ["ideographic space", "\u3000"],
    ["em space", "\u2003"],
    ["narrow no-break space", "\u202f"],
    ["byte order mark", "\ufeff"],
  ])("accepts %s after heading markers and around italics", (_name, ch) => {
    const input = [
      ch + "# body",
      "##" + ch + "Київ" + ch,
      ch + "_日本語_" + ch,
    ].join("\n");
    const result = extract(input);
    expect(result.headers).toEqual([{ level: 2, text: "Київ" }]);
    expect(result.italic).toEqual(["日本語"]);
  });

  it("keeps frontmatter preceded by a byte order mark as body content", () => {
    const document = "---\ntitle: Київ\n---\nbody";
    expect(parseFrontmatter("\ufeff" + document)).toEqual({
      data: null,
      content: "\ufeff" + document,
      hasFrontmatter: false,
    });
    expect(parseFrontmatter(document).hasFrontmatter).toBe(true);
  });

  it("preserves isolated surrogate code units and control characters", () => {
    const text = "\ud800x\udfff\u0000\ufffd";
    const result = extract("[" + text + "](./value)\n## " + text);
    expect(result.links).toEqual([{ text, url: "./value" }]);
    expect(result.headers).toEqual([{ level: 2, text }]);
  });
});

describe("mixed line endings", () => {
  it("extracts consecutive lists and headings across LF, CRLF, and CR", () => {
    const input =
      "# Перший\r\n" +
      "* один\r" +
      "* два\n" +
      "1. 一\r\n" +
      "2. 二\r" +
      "## Другий\n" +
      "> цитата\r\n" +
      "> 引用";
    const result = extract(input);
    expect(result.headers).toEqual([
      { level: 1, text: "Перший" },
      { level: 2, text: "Другий" },
    ]);
    expect(result.unorderedLists).toEqual([" один", " два"]);
    expect(result.orderedLists).toEqual([" 一", " 二"]);
    expect(result.blockquotes).toEqual([" цитата", " 引用"]);
  });

  it("keeps the internal line endings of a multiline link label", () => {
    const label = "Київ\r\n東京\r서울\n";
    expect(extractLinks("[" + label + "](./cities)")).toEqual([
      { text: label, url: "./cities" },
    ]);
  });

  it("does not match inline code across CRLF but matches a following span", () => {
    const input = [T + "відкрито", "далі", T + "готово" + T].join("\r\n");
    expect(extract(input).inlineCode).toEqual(["готово"]);
  });

  it("parses mixed-ending frontmatter and preserves body endings", () => {
    const body = "# Тіло\r\n次の行\rlast\n";
    const input =
      "--- \t\r\n" +
      "title: Київ\n" +
      "items:\r\n" +
      "  - name: 東京\r\n" +
      "  - 서울\n" +
      "---\t\r\n" +
      body;
    expect(parseFrontmatter(input)).toEqual({
      data: { title: "Київ", items: [{ name: "東京" }, "서울"] },
      content: body,
      hasFrontmatter: true,
    });
  });

  it("keeps Unicode line and paragraph separators inside inline code", () => {
    const text = "до\u2028після\u2029кінець";
    expect(
      [...(T + text + T).matchAll(REGEXP_INLINE_CODE)].map((m) => m[2])
    ).toEqual([text]);
    expect(extract("# " + text).headers).toEqual([{ level: 1, text: "до" }]);
  });
});

describe("nested structures and syntax boundaries", () => {
  it(
    "extracts the innermost link after many stacked opening brackets",
    () => {
      const input = "[".repeat(2000) + "Київ 😀](./inner)";
      expect(extractLinks(input)).toEqual([
        { text: "Київ 😀", url: "./inner" },
      ]);

      const imageInput =
        "[".repeat(2000) + "![東京](./a.png)" + "\n[next](./b)";
      expect(extractImages(imageInput)).toEqual([
        { alt: "東京", url: "./a.png" },
      ]);
      expect(extractLinks(imageInput)).toEqual([
        { text: "東京", url: "./a.png" },
        { text: "next", url: "./b" },
      ]);
    },
    GENEROUS_TIMEOUT
  );

  it(
    "preserves deep blockquote prefixes as flat quoted text",
    () => {
      const depth = 1000;
      const input = "\n" + "> ".repeat(depth) + "центр\n&gt; encoded";
      expect(extract(input).blockquotes).toEqual([
        " " + "> ".repeat(depth - 1) + "центр",
        " encoded",
      ]);
    },
    GENEROUS_TIMEOUT
  );

  it(
    "builds and leaves a deeply nested frontmatter map",
    () => {
      const depth = 40;
      const lines = ["---"];
      for (let i = 0; i < depth; i++) {
        lines.push(" ".repeat(i * 2) + "рівень" + i + ":");
      }
      lines.push(
        " ".repeat(depth * 2) + "кінець: 完",
        "after: done",
        "---",
        ""
      );
      const parsed = parseFrontmatter(lines.join("\n"));
      expect(parsed.hasFrontmatter).toBe(true);
      let node: unknown = parsed.data;
      for (let i = 0; i < depth; i++) {
        node = (node as Record<string, unknown>)["рівень" + i];
        expect(node).toBeTypeOf("object");
      }
      expect(node).toEqual({ кінець: "完" });
      expect(parsed.data?.after).toBe("done");
    },
    GENEROUS_TIMEOUT
  );

  it("treats nested custom-block openings as flat content", () => {
    const input = [
      ":::outer",
      ":::inner",
      "текст",
      ":::",
      ":::next",
      "日本語",
      ":::",
    ].join("\n");
    expect(
      extractCustomBlocks(input).map(({ name, body }) => ({ name, body }))
    ).toEqual([
      { name: "outer", body: ":::inner\nтекст" },
      { name: "next", body: "日本語" },
    ]);
  });

  it.each([0, 1, 6, 7])(
    "applies the heading-level boundary to %i hash characters",
    (count) => {
      const input = "#".repeat(count) + " Заголовок";
      expect(extractHeaders(input)).toEqual(
        count >= 1 && count <= 6 ? [{ level: count, text: "Заголовок" }] : []
      );
    }
  );

  it.each(["-", "*", "_"])(
    "recognizes horizontal rules made of %s only from five characters",
    (ch) => {
      for (const length of [4, 5, 6]) {
        const line = ch.repeat(length);
        expect([...line.matchAll(REGEXP_HR)].map((m) => m[1])).toEqual(
          length >= 5 ? [line] : []
        );
        expect([...(line + "x").matchAll(REGEXP_HR)]).toEqual([]);
      }
    }
  );

  it.each([
    ["backtick", T],
    ["tilde", "~"],
  ])("requires the matching %s fence type and length", (_name, ch) => {
    const fence = ch.repeat(4);
    const other = ch === T ? "~".repeat(4) : T.repeat(4);
    const body = ["початок", ch.repeat(3), other, "кінець"].join("\r\n");
    const input = [fence + "ts", body, fence].join("\r\n");
    expect(extract(input).codeBlocks).toEqual([
      { language: "ts", code: body },
    ]);
    expect(
      extract([ch.repeat(2), "not fenced", ch.repeat(2)].join("\n"))
        .codeBlocks
    ).toEqual([]);
  });

  it("distinguishes empty link labels, empty destinations, and empty alt text", () => {
    const result = extract("[](./a) ![](./b.png) [other](x)");
    expect(result.images).toEqual([{ alt: "", url: "./b.png" }]);
    expect(result.links).toEqual([
      { text: "", url: "./a" },
      { text: "", url: "./b.png" },
      { text: "other", url: "x" },
    ]);
    expect(extractLinks("[text]()")).toEqual([]);
  });

  it("preserves replacement-pattern characters in extracted text", () => {
    const literal = ["$&", "$$", "$1", "$" + String.fromCharCode(39)].join(
      " "
    );
    const input = [
      T + literal + T,
      "",
      F,
      literal,
      F,
      "",
      "__" + literal + "__",
      "[" + literal + "](./literal)",
    ].join("\n");
    const result = extract(input);
    expect(result.inlineCode).toEqual([literal]);
    expect(result.codeBlocks).toEqual([{ language: "", code: literal }]);
    expect(result.bold).toEqual([literal]);
    expect(result.links).toEqual([{ text: literal, url: "./literal" }]);
  });
});
