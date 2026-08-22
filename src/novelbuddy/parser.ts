import * as cheerio from "cheerio";
import { NovelDetails, ChapterItem, SearchResult } from "../_base/extension-interface";

export function parseNovelDetails(payload: string, baseUrl: string): NovelDetails {
  const $ = cheerio.load(payload);
  const nextDataScript = $("#__NEXT_DATA__").text().trim();
  
  if (nextDataScript) {
    try {
      const nextData = JSON.parse(nextDataScript);
      const comic = nextData?.props?.pageProps?.comic;
      if (comic) {
        return {
          title: comic.name ?? comic.title ?? "",
          author: extractAuthorFromComic(comic),
          coverUrl: resolveImageUrl(comic.image ?? comic.cover ?? "", baseUrl),
          summary: stripHtml(comic.summary ?? comic.description ?? ""),
          status: normalizeStatus(comic.status ?? ""),
          genres: extractGenresFromComic(comic),
        };
      }
    } catch (_) {}
  }

  const title = $("h1.novel-title").text().trim() ||
    $("h1").first().text().trim() ||
    $("title").text().replace("| NovelBuddy", "").trim();

  const author = $(".author span, .novel-author a, a[href*='/author/']").first().text().trim() ||
    $("span:contains('Author')").next().text().trim() ||
    "Unknown";

  const coverEl = $(".novel-cover img, .book-cover img, .novel-thumbnail img, figure.cover img").first();
  const coverUrl = resolveImageUrl(coverEl.attr("src") || coverEl.attr("data-src") || "", baseUrl);

  const summaryHtml = $(".novel-summary .content, .summary-content, .description-content, .novel-body .content").html() ||
    $(".novel-summary, .desc-text").html() || "";
  const summary = stripHtml(summaryHtml);

  const statusText = $(".novel-status span, .status span, span.status, li:contains('Status') span").text().trim() ||
    $("[class*='status']").first().text().trim();
  const status = normalizeStatus(statusText);

  const genres: string[] = [];
  $(".novel-genres a, .genres a, .tags a, a[href*='/genre/']").each((_, el) => {
    const g = $(el).text().trim();
    if (g && !genres.includes(g)) genres.push(g);
  });

  return { title, author, coverUrl, summary, status, genres };
}

export function parseChapterList(payload: string): ChapterItem[] {
  const $ = cheerio.load(payload);
  const nextDataScript = $("#__NEXT_DATA__").text().trim();
  
  if (nextDataScript) {
    try {
      const nextData = JSON.parse(nextDataScript);
      const chapters = nextData?.props?.pageProps?.chapters;
      if (Array.isArray(chapters) && chapters.length > 0) {
        return chapters.map((ch: any) => ({
          title: ch.name ?? ch.title ?? `Chapter ${ch.number ?? "?"}`,
          url: ch.slug ? `/novel/${ch.comicSlug ?? ""}/chapter-${ch.slug}` : ch.url ?? "",
          date: ch.updatedAt ?? ch.createdAt ?? undefined,
        }));
      }
    } catch (_) {}
  }

  const chapters: ChapterItem[] = [];
  const chapterSelector = ".chapter-list li a, .chapters-list a, ul.chapter-list a, .volume-list .chapter a";

  $(chapterSelector).each((_, el) => {
    const $el = $(el);
    const title = $el.find(".chapter-title, .name").text().trim() || $el.attr("title") || $el.text().trim();
    const url = $el.attr("href") ?? "";
    const date = $el.find(".chapter-date, .date, time").attr("datetime") ?? undefined;
    if (url) chapters.push({ title, url, date });
  });

  return chapters;
}

export function parseChapterText(payload: string): string[] {
  const $ = cheerio.load(payload);
  const nextDataScript = $("#__NEXT_DATA__").text().trim();
  
  if (nextDataScript) {
    try {
      const nextData = JSON.parse(nextDataScript);
      const content = nextData?.props?.pageProps?.htmlContent || nextData?.props?.pageProps?.chapterContent;
      if (content && typeof content === "string" && content.length > 50) {
        const $c = cheerio.load(content);
        return extractParagraphs($c);
      }
    } catch (_) {}
  }

  const contentEl = $("#chapter-content, .chapter-content, .reading-content, .text-left.leading-relaxed, article.chapter-content, .content-inner").first();

  if (!contentEl.length) {
    return extractParagraphs($, "body");
  }

  contentEl.find("script, style, ins, iframe, .adsbygoogle, [class*='ad-'], [id*='ad-'], .chapter-warning, .disclaimer, nav, footer, .chapter-nav, .navigation, button, form").remove();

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
    return rawText.split(/\n{2,}/).map((s) => s.trim()).filter((s) => s.length > 2);
  }

  return paragraphs;
}

export function parseSearchResults(payload: string, baseUrl: string): SearchResult[] {
  const $ = cheerio.load(payload);
  const nextDataScript = $("#__NEXT_DATA__").text().trim();
  
  if (nextDataScript) {
    try {
      const nextData = JSON.parse(nextDataScript);
      const pp = nextData?.props?.pageProps;
      const comics = pp?.comics || pp?.data?.comics || pp?.novels || 
                     pp?.latest?.items || pp?.latest?.data || pp?.popularItems || pp?.trendingItems || pp?.items || pp?.ssrItems;
      if (Array.isArray(comics) && comics.length > 0) {
        return comics.map((c: any) => ({
          title: c.name ?? c.title ?? "",
          url: c.url ?? `/${c.slug ?? ""}`,
          coverUrl: resolveImageUrl(c.image ?? c.cover ?? "", baseUrl),
          summary: stripHtml(c.summary ?? c.description ?? "").slice(0, 300),
        }));
      }
    } catch (_) {}
  }

  const results: SearchResult[] = [];
  $(".novel-item, .book-item, .list-truyen-item-wrap, .search-item").each((_, el) => {
    const $el = $(el);
    const linkEl = $el.find("a[href*='/novel/']").first();
    const title = $el.find(".novel-title, .title, h3").text().trim() || linkEl.attr("title") || "";
    const url = linkEl.attr("href") ?? "";
    const imgEl = $el.find("img").first();
    const coverUrl = resolveImageUrl(imgEl.attr("src") || imgEl.attr("data-src") || "", baseUrl);
    const summary = $el.find(".summary, .desc").text().trim().slice(0, 300);
    if (url && title) results.push({ title, url, coverUrl, summary });
  });

  return results;
}

// ─── Private Helpers ────────────────────────────────────────────────────────

function resolveImageUrl(url: string, baseUrl: string): string {
  if (!url) return "";
  if (url.startsWith("http")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  if (url.startsWith("/")) return `${baseUrl}${url}`;
  return url;
}

function stripHtml(html: string): string {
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

function normalizeStatus(raw: string): 'Ongoing' | 'Completed' | 'Hiatus' | 'Unknown' {
  const s = (raw ?? "").toLowerCase().trim();
  if (s.includes("complet")) return "Completed";
  if (s.includes("ongoing") || s.includes("on-going") || s.includes("updating")) return "Ongoing";
  if (s.includes("hiatus") || s.includes("pause")) return "Hiatus";
  return "Unknown";
}

function extractAuthorFromComic(comic: any): string {
  if (!comic) return "Unknown";
  if (comic.authors && Array.isArray(comic.authors) && comic.authors.length > 0) {
    return comic.authors.map((a: any) => a.name ?? a).join(", ");
  }
  return comic.author ?? "Unknown";
}

function extractGenresFromComic(comic: any): string[] {
  if (!comic) return [];
  if (comic.genres && Array.isArray(comic.genres)) {
    return comic.genres.map((g: any) => g.name ?? g).filter(Boolean);
  }
  if (comic.categories && Array.isArray(comic.categories)) {
    return comic.categories.map((c: any) => c.name ?? c).filter(Boolean);
  }
  return [];
}

function extractParagraphs($: cheerio.CheerioAPI, root: any = null): string[] {
  const container = root ? $(root) : $.root();
  const paragraphs: string[] = [];
  container.find("p").each((_, el) => {
    const text = $(el).text().trim();
    if (text.length > 2) paragraphs.push(text);
  });
  return paragraphs;
}
