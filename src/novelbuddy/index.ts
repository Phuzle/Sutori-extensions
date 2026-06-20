import * as cheerio from "cheerio";
import { SutoriExtension } from "../_base/extension-interface.ts";

class NovelBuddyExtension extends SutoriExtension {
  get id() { return "novelbuddy"; }
  get name() { return "NovelBuddy"; }
  get baseUrl() { return "https://novelbuddy.com"; }
  get version() { return "1.0.1"; }
  get langs() { return ["en"]; }
  get iconUrl() { return "https://novelbuddy.com/favicon.ico"; }

  // ─── Novel Details ────────────────────────────────────────────────────────

  getNovelDetails(payload: string): string {
    try {
      // Allow passing JSON API response or HTML payload
      if (payload.trim().startsWith("{")) {
         // Placeholder for future API compatibility logic
         // For now, NovelBuddy uses HTML
      }

      const $ = cheerio.load(payload);

      // Try extracting from Next.js __NEXT_DATA__ JSON first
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
        } catch (_) {}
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

      const coverEl =
        $(".novel-cover img, .book-cover img, .novel-thumbnail img, figure.cover img").first();
      const coverUrl = this._resolveImageUrl(
        coverEl.attr("src") || coverEl.attr("data-src") || ""
      );

      const summaryHtml =
        $(".novel-summary .content, .summary-content, .description-content, .novel-body .content").html() ||
        $(".novel-summary, .desc-text").html() || "";
      const summary = this._stripHtml(summaryHtml);

      const statusText =
        $(".novel-status span, .status span, span.status, li:contains('Status') span").text().trim() ||
        $("[class*='status']").first().text().trim();
      const status = this._normalizeStatus(statusText);

      const genres: string[] = [];
      $(".novel-genres a, .genres a, .tags a, a[href*='/genre/']").each((_, el) => {
        const g = $(el).text().trim();
        if (g && !genres.includes(g)) genres.push(g);
      });

      return JSON.stringify({ title, author, coverUrl, summary, status, genres });
    } catch (err: any) {
      return JSON.stringify({
        title: "", author: "", coverUrl: "", summary: "",
        status: "Unknown", genres: [],
        _error: err.message,
      });
    }
  }

  // ─── Chapter List ─────────────────────────────────────────────────────────

  getChapterList(payload: string): string {
    try {
      const $ = cheerio.load(payload);

      const nextDataScript = $("#__NEXT_DATA__").text().trim();
      if (nextDataScript) {
        try {
          const nextData = JSON.parse(nextDataScript);
          const chapters = nextData?.props?.pageProps?.chapters;
          if (Array.isArray(chapters) && chapters.length > 0) {
            return JSON.stringify(
              chapters.map((ch: any) => ({
                title: ch.name ?? ch.title ?? `Chapter ${ch.number ?? "?"}`,
                url: ch.slug ? `/novel/${ch.comicSlug ?? ""}/chapter-${ch.slug}` : ch.url ?? "",
                date: ch.updatedAt ?? ch.createdAt ?? null,
              }))
            );
          }
        } catch (_) {}
      }

      const chapters: any[] = [];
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
    } catch (err: any) {
      return JSON.stringify([{ _error: err.message }]);
    }
  }

  // ─── Chapter Text ─────────────────────────────────────────────────────────

  getChapterText(payload: string): string {
    try {
      if (payload.trim().startsWith("{")) {
        // API response fallback placeholder
      }

      const $ = cheerio.load(payload);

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

      const contentEl = $(
        "#chapter-content, .chapter-content, .reading-content, " +
        ".text-left.leading-relaxed, article.chapter-content, " +
        ".content-inner"
      ).first();

      if (!contentEl.length) {
        return this._extractParagraphs($, "body");
      }

      contentEl.find(
        "script, style, ins, iframe, .adsbygoogle, [class*='ad-'], " +
        "[id*='ad-'], .chapter-warning, .disclaimer, nav, footer, " +
        ".chapter-nav, .navigation, button, form"
      ).remove();

      const paragraphs: string[] = [];
      contentEl.find("p, div.paragraph, br").each((_, el) => {
        if (el.tagName === "br") return;
        const text = $(el).text().trim();
        if (text.length > 2) {
          paragraphs.push(text);
        }
      });

      if (paragraphs.length === 0) {
        const rawText = contentEl.text().trim();
        return JSON.stringify(
          rawText.split(/\n{2,}/).map((s) => s.trim()).filter((s) => s.length > 2)
        );
      }

      return JSON.stringify(paragraphs);
    } catch (err: any) {
      return JSON.stringify([`[Error extracting chapter text: ${err.message}]`]);
    }
  }

  // ─── Search ───────────────────────────────────────────────────────────────

  getSearchResults(payload: string, query: string): string {
    try {
      const $ = cheerio.load(payload);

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
              comics.map((c: any) => ({
                title: c.name ?? c.title ?? "",
                url: `/novel/${c.slug ?? ""}`,
                coverUrl: this._resolveImageUrl(c.image ?? c.cover ?? ""),
                summary: this._stripHtml(c.summary ?? c.description ?? "").slice(0, 300),
              }))
            );
          }
        } catch (_) {}
      }

      const results: any[] = [];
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
    } catch (err: any) {
      return JSON.stringify([{ _error: err.message }]);
    }
  }

  buildSearchUrl(query: string, page = 1): string {
    const encoded = encodeURIComponent(query.trim());
    return `${this.baseUrl}/search?q=${encoded}&page=${page}`;
  }

  buildLatestUrl(page = 1): string {
    return `${this.baseUrl}/latest?page=${page}`;
  }

  buildBrowseUrl(page = 1): string {
    return `${this.baseUrl}/home?page=${page}`;
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────

  private _resolveImageUrl(url: string): string {
    if (!url) return "";
    if (url.startsWith("http")) return url;
    if (url.startsWith("//")) return `https:${url}`;
    if (url.startsWith("/")) return `${this.baseUrl}${url}`;
    return url;
  }

  private _stripHtml(html: string): string {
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

  private _normalizeStatus(raw: string): string {
    const s = (raw ?? "").toLowerCase().trim();
    if (s.includes("complet")) return "Completed";
    if (s.includes("ongoing") || s.includes("on-going") || s.includes("updating")) return "Ongoing";
    if (s.includes("hiatus") || s.includes("pause")) return "Hiatus";
    return "Unknown";
  }

  private _extractAuthorFromComic(comic: any): string {
    if (!comic) return "Unknown";
    if (comic.authors && Array.isArray(comic.authors) && comic.authors.length > 0) {
      return comic.authors.map((a: any) => a.name ?? a).join(", ");
    }
    return comic.author ?? "Unknown";
  }

  private _extractGenresFromComic(comic: any): string[] {
    if (!comic) return [];
    if (comic.genres && Array.isArray(comic.genres)) {
      return comic.genres.map((g: any) => g.name ?? g).filter(Boolean);
    }
    if (comic.categories && Array.isArray(comic.categories)) {
      return comic.categories.map((c: any) => c.name ?? c).filter(Boolean);
    }
    return [];
  }

  private _extractParagraphs($: cheerio.CheerioAPI, root: any = null): string {
    const container = root ? $(root) : $.root();
    const paragraphs: string[] = [];
    container.find("p").each((_, el) => {
      const text = $(el).text().trim();
      if (text.length > 2) paragraphs.push(text);
    });
    return JSON.stringify(paragraphs);
  }
}

// ─── Singleton export + global function bridge ────────────────────────────

const _extension = new NovelBuddyExtension();

// @ts-ignore: Required for global binding in QuickJS
globalThis.getNovelDetails = (payload: string) => _extension.getNovelDetails(payload);
// @ts-ignore
globalThis.getChapterList = (payload: string) => _extension.getChapterList(payload);
// @ts-ignore
globalThis.getChapterText = (payload: string) => _extension.getChapterText(payload);
// @ts-ignore
globalThis.getSearchResults = (payload: string, query: string) => _extension.getSearchResults(payload, query);
// @ts-ignore
globalThis.buildSearchUrl = (query: string, page: number) => _extension.buildSearchUrl(query, page);
// @ts-ignore
globalThis.buildLatestUrl = (page: number) => _extension.buildLatestUrl(page);
// @ts-ignore
globalThis.buildBrowseUrl = (page: number) => _extension.buildBrowseUrl(page);

// @ts-ignore
globalThis.EXTENSION_MANIFEST = {
  id: _extension.id,
  name: _extension.name,
  baseUrl: _extension.baseUrl,
  version: _extension.version,
  langs: _extension.langs,
  iconUrl: _extension.iconUrl,
};
