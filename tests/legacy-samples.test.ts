import { describe, it, expect, beforeEach } from 'vitest';
import {
  extract,
  extractLinks,
  extractImages,
  extractHeaders,
  REGEXP_HEADER,
  REGEXP_LINK,
  REGEXP_IMAGE,
  REGEXP_STRONG,
  REGEXP_ITALIC,
  REGEXP_DEL,
  REGEXP_CODE,
  REGEXP_BLOCKQUOTE,
  REGEXP_HR,
  REGEXP_UL_LIST,
  REGEXP_OL_LIST,
} from '../src/index';
import {
  MARKDOWN_SAMPLES,
  FULL_MARKDOWN,
  HEADER_SAMPLES,
  LIST_SAMPLES,
  CONTENT_SNIPPETS,
} from './fixtures/samples';

function reset(...regexes: RegExp[]) {
  for (const r of regexes) r.lastIndex = 0;
}

describe('salvaged legacy samples', () => {
  beforeEach(() => {
    reset(
      REGEXP_HEADER,
      REGEXP_LINK,
      REGEXP_IMAGE,
      REGEXP_STRONG,
      REGEXP_ITALIC,
      REGEXP_DEL,
      REGEXP_CODE,
      REGEXP_BLOCKQUOTE,
      REGEXP_HR,
      REGEXP_UL_LIST,
      REGEXP_OL_LIST,
    );
  });

  describe('MARKDOWN_SAMPLES', () => {
    it('header sample matches REGEXP_HEADER', () => {
      expect(REGEXP_HEADER.test(MARKDOWN_SAMPLES.header)).toBe(true);
    });

    it('image and link samples match', () => {
      expect(REGEXP_IMAGE.test(MARKDOWN_SAMPLES.image)).toBe(true);
      expect(REGEXP_LINK.test(MARKDOWN_SAMPLES.link)).toBe(true);
    });

    it('inline formatting samples match', () => {
      expect(REGEXP_STRONG.test(MARKDOWN_SAMPLES.strong)).toBe(true);
      expect(REGEXP_DEL.test(MARKDOWN_SAMPLES.del)).toBe(true);
      expect(REGEXP_CODE.test(MARKDOWN_SAMPLES.code)).toBe(true);
      expect(REGEXP_ITALIC.test(MARKDOWN_SAMPLES.em)).toBe(true);
    });

    it('blockquote and hr samples match', () => {
      expect(REGEXP_BLOCKQUOTE.test(MARKDOWN_SAMPLES.blockquote)).toBe(true);
      expect(REGEXP_HR.test(MARKDOWN_SAMPLES.hr)).toBe(true);
    });

    it('list samples match', () => {
      expect(REGEXP_UL_LIST.test(MARKDOWN_SAMPLES.ulList)).toBe(true);
      expect(REGEXP_OL_LIST.test(MARKDOWN_SAMPLES.olList)).toBe(true);
    });
  });

  describe('FULL_MARKDOWN with modern extract helpers', () => {
    it('extract() finds headers, links, images, and emphasis', () => {
      const result = extract(FULL_MARKDOWN);
      expect(result.headers.length).toBeGreaterThanOrEqual(2);
      expect(result.links.length).toBeGreaterThanOrEqual(1);
      expect(result.images.length).toBeGreaterThanOrEqual(1);
      expect(result.strong.length + result.italic.length).toBeGreaterThan(0);
    });

    it('extractLinks / extractImages / extractHeaders return structured data', () => {
      const links = extractLinks(FULL_MARKDOWN);
      const images = extractImages(FULL_MARKDOWN);
      const headers = extractHeaders(FULL_MARKDOWN);

      expect(links.some((l) => l.url === 'https://example.com')).toBe(true);
      expect(images.some((i) => i.url.includes('img.png'))).toBe(true);
      expect(headers.some((h) => h.text === 'Main Title')).toBe(true);
    });
  });

  describe('HEADER_SAMPLES and LIST_SAMPLES', () => {
    it('valid header samples match, invalid do not', () => {
      for (const sample of HEADER_SAMPLES.valid) {
        REGEXP_HEADER.lastIndex = 0;
        expect(REGEXP_HEADER.test(sample)).toBe(true);
      }
      for (const sample of HEADER_SAMPLES.invalid) {
        REGEXP_HEADER.lastIndex = 0;
        expect(REGEXP_HEADER.test(sample)).toBe(false);
      }
    });

    it('valid list samples match', () => {
      for (const sample of LIST_SAMPLES.ul.valid) {
        REGEXP_UL_LIST.lastIndex = 0;
        expect(REGEXP_UL_LIST.test(sample)).toBe(true);
      }
      for (const sample of LIST_SAMPLES.ol.valid) {
        REGEXP_OL_LIST.lastIndex = 0;
        expect(REGEXP_OL_LIST.test(sample)).toBe(true);
      }
    });
  });

  describe('CONTENT_SNIPPETS (realistic multi-element samples)', () => {
    it('em snippet contains italic and strong', () => {
      const result = extract(CONTENT_SNIPPETS.em);
      expect(result.italic.length + result.strong.length).toBeGreaterThan(0);
    });

    it('header snippet yields headers and a link', () => {
      const headers = extractHeaders(CONTENT_SNIPPETS.header);
      const links = extractLinks(CONTENT_SNIPPETS.header);
      expect(headers.length).toBeGreaterThanOrEqual(2);
      expect(links.length).toBeGreaterThanOrEqual(1);
    });

    it('br snippet yields links and bold', () => {
      const links = extractLinks(CONTENT_SNIPPETS.br);
      const result = extract(CONTENT_SNIPPETS.br);
      expect(links.length).toBeGreaterThanOrEqual(2);
      expect(result.strong.length).toBeGreaterThan(0);
    });
  });
});
