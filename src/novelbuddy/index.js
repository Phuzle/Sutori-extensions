/**
 * NovelBuddy Extension for Sutori
 * =================================
 * Source: https://novelbuddy.com
 * API:    https://api.novelbuddy.com
 *
 * NovelBuddy is a Next.js application. Its pages are server-side rendered,
 * so the HTML returned by Dio contains fully hydrated content that can be
 * parsed with Cheerio without requiring JavaScript execution.
 *
 * URL Patterns:
 *   Novel Detail:  https://novelbuddy.com/novel/<slug>
 *   Chapter Read:  https://novelbuddy.com/novel/<slug>/chapter-<n>
 *   Search:        https://novelbuddy.com/search?q=<query>&page=<n>
 *   Browse/Latest: https://novelbuddy.com/latest?page=<n>
 *   Genre Browse:  https://novelbuddy.com/genre/<genre-slug>?page=<n>
 */

import * as cheerio from "cheerio";
import { SutoriExtension } from "../_base/extension-interface.js";

class NovelBuddyExtension extends SutoriExtension {
  get id() { return "novelbuddy"; }
  get name() { return "NovelBuddy"; }
  get baseUrl() { return "https://novelbuddy.com"; }
  get version() { return "1.0.0"; }
  get lang() { return "en"; }

  // ─── Novel Details ────────────────────────────────────────────────────────

  /**
   * Parse novel metadata from a novel detail page.
   * Novel page URL: https://novelbuddy.com/novel/<slug>
   *
   * @param {string} rawHtml
   * @returns {string} JSON-stringified NovelDetails
   */
  getNovelDetails(rawHtml) {
    try {
      const $ = cheerio.load(rawHtml);

      // Try extracting from Next.js __NEXT_DATA__ JSON first (most reliable)
      const nextDataScript = $("#__NEXT_DATA__").text().trim();
      if (nextDataScript) {
        try {
          const nextData = JSON.parse(nextDataScript);
          const comic = nextData?.props?.pageProps?.comic;
          if (comic) {
            return JSON.stringify({
              title: comic.name ?? comic.title ?? "",
              author: this._extractAuthorFromComic(comic),
              coverUrl: this._resolveImageUrl(comic.image ?? comic.cover ?? ""),
              summary: this._stripHtml(comic.summary ?? comic.description ?? ""),
              status: this._normalizeStatus(comic.status ?? ""),
              genres: this._extractGenresFromComic(comic),
            });
          }
        } catch (_) {
          // Fall through to DOM parsing
        }
      }

      // Fallback: DOM-based parsing
      const title =
        $("h1.novel-title").text().trim() ||
        $("h1").first().text().trim() ||
        $("title").text().replace("| NovelBuddy", "").trim();

      const author =
        $(".author span, .novel-author a, a[href*='/author/']").first().text().trim() ||
        $("span:contains('Author')").next().text().trim() ||
        "Unknown";

      // Cover image — NovelBuddy uses various selectors depending on layout version
      const coverEl =
        $(".novel-cover img, .book-cover img, .novel-thumbnail img, figure.cover img").first();
      const coverUrl = this._resolveImageUrl(
        coverEl.attr("src") || coverEl.attr("data-src") || ""
      );

      // Summary — strip HTML tags from the description block
      const summaryHtml =
        $(".novel-summary .content, .summary-content, .description-content, .novel-body .content").html() ||
        $(".novel-summary, .desc-text").html() || "";
      const summary = this._stripHtml(summaryHtml);

      // Status badge
      const statusText =
        $(".novel-status span, .status span, span.status, li:contains('Status') span").text().trim() ||
        $("[class*='status']").first().text().trim();
      const status = this._normalizeStatus(statusText);

      // Genres — anchor tags inside genre/tag section
      const genres = [];
      $(".novel-genres a, .genres a, .tags a, a[href*='/genre/']").each((_, el) => {
        const g = $(el).text().trim();
        if (g && !genres.includes(g)) genres.push(g);
      });

      return JSON.stringify({ title, author, coverUrl, summary, status, genres });
    } catch (err) {
      return JSON.stringify({
        title: "", author: "", coverUrl: "", summary: "",
        status: "Unknown", genres: [],
        _error: err.message,
      });
    }
  }

  // ─── Chapter List ─────────────────────────────────────────────────────────

  /**
   * Parse the chapter list from the novel detail page HTML.
   * NovelBuddy embeds chapter data in __NEXT_DATA__ on the novel page.
   *
   * @param {string} rawHtml
   * @returns {string} JSON-stringified ChapterItem[]
   */
  getChapterList(rawHtml) {
    try {
      const $ = cheerio.load(rawHtml);

      // Primary: extract from __NEXT_DATA__ JSON
      const nextDataScript = $("#__NEXT_DATA__").text().trim();
      if (nextDataScript) {
        try {
          const nextData = JSON.parse(nextDataScript);
          const chapters = nextData?.props?.pageProps?.chapters;
          if (Array.isArray(chapters) && chapters.length > 0) {
            return JSON.stringify(
              chapters.map((ch) => ({
                title: ch.name ?? ch.title ?? `Chapter ${ch.number ?? "?"}`,
                url: ch.slug ? `/novel/${ch.comicSlug ?? ""}/chapter-${ch.slug}` : ch.url ?? "",
                date: ch.updatedAt ?? ch.createdAt ?? null,
              }))
            );
          }
        } catch (_) {}
      }

      // Fallback: DOM parse chapter list items
      const chapters = [];
      const chapterSelector =
        ".chapter-list li a, .chapters-list a, ul.chapter-list a, .volume-list .chapter a";

      $(chapterSelector).each((_, el) => {
        const $el = $(el);
        const title =
          $el.find(".chapter-title, .name").text().trim() ||
          $el.attr("title") ||
          $el.text().trim();
        const url = $el.attr("href") ?? "";
        const date = $el.find(".chapter-date, .date, time").attr("datetime") ?? null;
        if (url) chapters.push({ title, url, date });
      });

      return JSON.stringify(chapters);
    } catch (err) {
      return JSON.stringify([{ _error: err.message }]);
    }
  }

  // ─── Chapter Text ─────────────────────────────────────────────────────────

  /**
   * Extract clean paragraph text from a chapter reading page.
   * Chapter page URL: https://novelbuddy.com/novel/<slug>/chapter-<n>
   *
   * @param {string} rawHtml
   * @returns {string} JSON-stringified string[] of paragraph texts
   */
  getChapterText(rawHtml) {
    try {
      const $ = cheerio.load(rawHtml);

      // Try __NEXT_DATA__ first — some chapter content is embedded as JSON
      const nextDataScript = $("#__NEXT_DATA__").text().trim();
      if (nextDataScript) {
        try {
          const nextData = JSON.parse(nextDataScript);
          const content =
            nextData?.props?.pageProps?.htmlContent ||
            nextData?.props?.pageProps?.chapterContent;
          if (content && typeof content === "string" && content.length > 50) {
            const $c = cheerio.load(content);
            return this._extractParagraphs($c);
          }
        } catch (_) {}
      }

      // Fallback: DOM parse the chapter content container
      // Remove noise elements before extracting text
      const contentEl = $(
        "#chapter-content, .chapter-content, .reading-content, " +
        ".text-left.leading-relaxed, article.chapter-content, " +
        ".content-inner"
      ).first();

      if (!contentEl.length) {
        // Last resort: try any large text block
        return this._extractParagraphs($, "body");
      }

      // Strip ads and irrelevant nodes from content area
      contentEl.find(
        "script, style, ins, iframe, .adsbygoogle, [class*='ad-'], " +
        "[id*='ad-'], .chapter-warning, .disclaimer, nav, footer, " +
        ".chapter-nav, .navigation, button, form"
      ).remove();

      const paragraphs = [];
      contentEl.find("p, div.paragraph, br").each((_, el) => {
        if (el.tagName === "br") return;
        const text = $(el).text().trim();
        if (text.length > 2) {
          paragraphs.push(text);
        }
      });

      // If no <p> tags found, fall back to line splitting on the text content
      if (paragraphs.length === 0) {
        const rawText = contentEl.text().trim();
        return JSON.stringify(
          rawText.split(/\n{2,}/).map((s) => s.trim()).filter((s) => s.length > 2)
        );
      }

      return JSON.stringify(paragraphs);
    } catch (err) {
      return JSON.stringify([`[Error extracting chapter text: ${err.message}]`]);
    }
  }

  // ─── Search ───────────────────────────────────────────────────────────────

  /**
   * Parse search result listing from HTML.
   * Search URL: https://novelbuddy.com/search?q=<query>&page=<n>
   *
   * @param {string} rawHtml
   * @param {string} query
   * @returns {string} JSON-stringified SearchResult[]
   */
  getSearchResults(rawHtml, query) {
    try {
      const $ = cheerio.load(rawHtml);

      // Try __NEXT_DATA__
      const nextDataScript = $("#__NEXT_DATA__").text().trim();
      if (nextDataScript) {
        try {
          const nextData = JSON.parse(nextDataScript);
          const comics =
            nextData?.props?.pageProps?.comics ||
            nextData?.props?.pageProps?.data?.comics ||
            nextData?.props?.pageProps?.novels;
          if (Array.isArray(comics) && comics.length > 0) {
            return JSON.stringify(
              comics.map((c) => ({
                title: c.name ?? c.title ?? "",
                url: `/novel/${c.slug ?? ""}`,
                coverUrl: this._resolveImageUrl(c.image ?? c.cover ?? ""),
                summary: this._stripHtml(c.summary ?? c.description ?? "").slice(0, 300),
              }))
            );
          }
        } catch (_) {}
      }

      // DOM fallback
      const results = [];
      $(".novel-item, .book-item, .list-truyen-item-wrap, .search-item").each((_, el) => {
        const $el = $(el);
        const linkEl = $el.find("a[href*='/novel/']").first();
        const title =
          $el.find(".novel-title, .title, h3").text().trim() ||
          linkEl.attr("title") || "";
        const url = linkEl.attr("href") ?? "";
        const imgEl = $el.find("img").first();
        const coverUrl = this._resolveImageUrl(
          imgEl.attr("src") || imgEl.attr("data-src") || ""
        );
        const summary = $el.find(".summary, .desc").text().trim().slice(0, 300);
        if (url && title) results.push({ title, url, coverUrl, summary });
      });

      return JSON.stringify(results);
    } catch (err) {
      return JSON.stringify([{ _error: err.message }]);
    }
  }

  /**
   * Build the search URL.
   * @param {string} query
   * @param {number} page
   * @returns {string}
   */
  buildSearchUrl(query, page = 1) {
    const encoded = encodeURIComponent(query.trim());
    return `${this.baseUrl}/search?q=${encoded}&page=${page}`;
  }

  /**
   * Build URL for the latest updates page.
   * @param {number} page
   * @returns {string}
   */
  buildLatestUrl(page = 1) {
    return `${this.baseUrl}/latest?page=${page}`;
  }

  /**
   * Build URL for the home/popular listing.
   * @param {number} page
   * @returns {string}
   */
  buildBrowseUrl(page = 1) {
    return `${this.baseUrl}/home?page=${page}`;
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────

  _resolveImageUrl(url) {
    if (!url) return "";
    if (url.startsWith("http")) return url;
    if (url.startsWith("//")) return `https:${url}`;
    if (url.startsWith("/")) return `${this.baseUrl}${url}`;
    return url;
  }

  _stripHtml(html) {
    if (!html) return "";
    return html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  _normalizeStatus(raw) {
    const s = (raw ?? "").toLowerCase().trim();
    if (s.includes("complet")) return "Completed";
    if (s.includes("ongoing") || s.includes("on-going") || s.includes("updating")) return "Ongoing";
    if (s.includes("hiatus") || s.includes("pause")) return "Hiatus";
    return "Unknown";
  }

  _extractAuthorFromComic(comic) {
    if (!comic) return "Unknown";
    if (comic.authors && Array.isArray(comic.authors) && comic.authors.length > 0) {
      return comic.authors.map((a) => a.name ?? a).join(", ");
    }
    return comic.author ?? "Unknown";
  }

  _extractGenresFromComic(comic) {
    if (!comic) return [];
    if (comic.genres && Array.isArray(comic.genres)) {
      return comic.genres.map((g) => g.name ?? g).filter(Boolean);
    }
    if (comic.categories && Array.isArray(comic.categories)) {
      return comic.categories.map((c) => c.name ?? c).filter(Boolean);
    }
    return [];
  }

  _extractParagraphs($, root = null) {
    const container = root ? $(root) : $.root();
    const paragraphs = [];
    container.find("p").each((_, el) => {
      const text = $(el).text().trim();
      if (text.length > 2) paragraphs.push(text);
    });
    return JSON.stringify(paragraphs);
  }
}

// ─── Singleton export + global function bridge ────────────────────────────
// The Sutori Flutter app calls these global functions via the QuickJS sandbox.
// They are bound to the singleton extension instance.

const _extension = new NovelBuddyExtension();

// Global contract functions (called by the Flutter QuickJS bridge)
function getNovelDetails(rawHtml) { return _extension.getNovelDetails(rawHtml); }
function getChapterList(rawHtml)  { return _extension.getChapterList(rawHtml); }
function getChapterText(rawHtml)  { return _extension.getChapterText(rawHtml); }
function getSearchResults(rawHtml, query) { return _extension.getSearchResults(rawHtml, query); }
function buildSearchUrl(query, page) { return _extension.buildSearchUrl(query, page); }
function buildLatestUrl(page) { return _extension.buildLatestUrl(page); }
function buildBrowseUrl(page) { return _extension.buildBrowseUrl(page); }

// Extension metadata object (Flutter reads this on install)
const EXTENSION_MANIFEST = {
  id: _extension.id,
  name: _extension.name,
  baseUrl: _extension.baseUrl,
  version: _extension.version,
  lang: _extension.lang,
};
