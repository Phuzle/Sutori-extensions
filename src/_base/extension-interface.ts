/**
 * Sutori Extension Interface
 * ==========================
 * Base class and TypeScript contract types for all Sutori scrapers.
 */

export interface NovelDetails {
  title: string;
  author: string;
  coverUrl: string;
  summary: string;
  status: 'Ongoing' | 'Completed' | 'Hiatus' | 'Unknown';
  genres: string[];
}

export interface ChapterItem {
  title: string;
  url: string;
  date?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  coverUrl: string;
  summary?: string;
}

export interface ExtensionManifest {
  id: string;
  name: string;
  baseUrl: string;
  version: string;
  lang?: string;
  langs?: string[];
  iconUrl?: string;
}

/**
 * Base extension class. All extensions should extend this.
 */
export abstract class SutoriExtension {
  abstract get id(): string;
  abstract get name(): string;
  abstract get baseUrl(): string;

  get version(): string {
    return "1.0.0";
  }

  get langs(): string[] {
    return ["en"];
  }

  get iconUrl(): string {
    return "";
  }

  /**
   * Parse novel metadata from the raw payload (HTML or JSON API response).
   */
  abstract getNovelDetails(payload: string): string;

  /**
   * Parse the full chapter list from the raw payload.
   */
  abstract getChapterList(payload: string): string;

  /**
   * Extract clean paragraph text from a chapter payload.
   */
  abstract getChapterText(payload: string): string;

  /**
   * Search for novels by query string.
   */
  abstract getSearchResults(payload: string, query: string): string;

  /**
   * Build the full search URL or API endpoint for a given query.
   */
  abstract buildSearchUrl(query: string, page?: number): string;

  /**
   * Build the full URL for a novel detail page.
   */
  buildNovelUrl(slug: string): string {
    return `${this.baseUrl}/${slug}`;
  }

  /**
   * Build the full URL for a chapter page.
   */
  buildChapterUrl(chapterUrl: string): string {
    if (chapterUrl.startsWith("http")) return chapterUrl;
    return `${this.baseUrl}${chapterUrl.startsWith("/") ? "" : "/"}${chapterUrl}`;
  }
}
