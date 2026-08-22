/**
 * Sutori Extension Interface
 * ==========================
 * Base class and TypeScript contract types for all Sutori scrapers.
 */

export interface SutoriRequest {
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
}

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

  // ─── Browse ─────────────────────────────────────────────────────────────────

  /**
   * Defines the HTTP request needed to fetch the browse/home page.
   */
  abstract getBrowseRequest(page: number): SutoriRequest;

  /**
   * Parses the HTML/JSON response from the browse request into a list of search results.
   */
  abstract parseBrowseResponse(payload: string): SearchResult[];

  // ─── Latest ─────────────────────────────────────────────────────────────────

  /**
   * Defines the HTTP request needed to fetch the latest updates page.
   */
  abstract getLatestRequest(page: number): SutoriRequest;

  /**
   * Parses the HTML/JSON response from the latest updates request into a list of search results.
   */
  abstract parseLatestResponse(payload: string): SearchResult[];

  // ─── Search ─────────────────────────────────────────────────────────────────

  /**
   * Defines the HTTP request needed to perform a search query.
   */
  abstract getSearchRequest(query: string, page: number): SutoriRequest;

  /**
   * Parses the HTML/JSON response from the search request into a list of search results.
   */
  abstract parseSearchResponse(payload: string): SearchResult[];

  // ─── Novel Details ──────────────────────────────────────────────────────────

  /**
   * Defines the HTTP request needed to fetch a novel's details page.
   */
  abstract getNovelDetailsRequest(url: string): SutoriRequest;

  /**
   * Parses the HTML/JSON response into NovelDetails metadata.
   */
  abstract parseNovelDetails(payload: string): NovelDetails;

  // ─── Chapter List ───────────────────────────────────────────────────────────

  /**
   * Defines the HTTP request needed to fetch a novel's chapter list.
   * By default, it's the same URL as the novel details. Extensions can override this.
   */
  getChapterListRequest(url: string): SutoriRequest {
    return this.getNovelDetailsRequest(url);
  }

  /**
   * Parses the HTML/JSON response into a list of ChapterItem.
   */
  abstract parseChapterList(payload: string): ChapterItem[];

  // ─── Chapter Text ───────────────────────────────────────────────────────────

  /**
   * Defines the HTTP request needed to fetch a chapter's text.
   */
  abstract getChapterTextRequest(url: string): SutoriRequest;

  /**
   * Parses the HTML/JSON response into clean paragraph texts.
   */
  abstract parseChapterText(payload: string): string[];

}
