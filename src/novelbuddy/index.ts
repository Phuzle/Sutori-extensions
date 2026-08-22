import { SutoriExtension, SutoriRequest, NovelDetails, ChapterItem, SearchResult } from "../_base/extension-interface";
import * as parser from "./parser";

class NovelBuddyExtension extends SutoriExtension {
  get id() { return "novelbuddy"; }
  get name() { return "NovelBuddy"; }
  get baseUrl() { return "https://novelbuddy.com"; }
  get version() { return "1.1.0"; }
  get langs() { return ["en"]; }
  get iconUrl() { return "https://novelbuddy.com/favicon.ico"; }

  // ─── Browse ───────────────────────────────────────────────────────────────

  getBrowseRequest(page: number): SutoriRequest {
    return {
      url: `${this.baseUrl}/home?page=${page}`,
      method: "GET",
    };
  }

  parseBrowseResponse(payload: string): SearchResult[] {
    return parser.parseSearchResults(payload, this.baseUrl);
  }

  // ─── Latest ───────────────────────────────────────────────────────────────

  getLatestRequest(page: number): SutoriRequest {
    return {
      url: `${this.baseUrl}/latest?page=${page}`,
      method: "GET",
    };
  }

  parseLatestResponse(payload: string): SearchResult[] {
    return parser.parseSearchResults(payload, this.baseUrl);
  }

  // ─── Search ───────────────────────────────────────────────────────────────

  getSearchRequest(query: string, page: number): SutoriRequest {
    const encoded = encodeURIComponent(query.trim());
    return {
      url: `${this.baseUrl}/search?q=${encoded}&page=${page}`,
      method: "GET",
    };
  }

  parseSearchResponse(payload: string): SearchResult[] {
    return parser.parseSearchResults(payload, this.baseUrl);
  }

  // ─── Novel Details ────────────────────────────────────────────────────────

  getNovelDetailsRequest(url: string): SutoriRequest {
    return {
      url: this.buildNovelUrl(url), // ensures it's a full URL
      method: "GET",
    };
  }

  parseNovelDetails(payload: string): NovelDetails {
    return parser.parseNovelDetails(payload, this.baseUrl);
  }

  // ─── Chapter List ─────────────────────────────────────────────────────────

  parseChapterList(payload: string): ChapterItem[] {
    return parser.parseChapterList(payload);
  }

  // ─── Chapter Text ─────────────────────────────────────────────────────────

  getChapterTextRequest(url: string): SutoriRequest {
    return {
      url: this.buildChapterUrl(url),
      method: "GET",
    };
  }

  parseChapterText(payload: string): string[] {
    return parser.parseChapterText(payload);
  }
}

// ─── Singleton export + global function bridge ────────────────────────────

const _extension = new NovelBuddyExtension();

// Standard trick to get the global scope in any JS environment (including QuickJS strict IIFEs)
const g = (new Function('return this'))();

g.getBrowseRequest = (page: number) => JSON.stringify(_extension.getBrowseRequest(page));
g.parseBrowseResponse = (payload: string) => JSON.stringify(_extension.parseBrowseResponse(payload));

g.getLatestRequest = (page: number) => JSON.stringify(_extension.getLatestRequest(page));
g.parseLatestResponse = (payload: string) => JSON.stringify(_extension.parseLatestResponse(payload));

g.getSearchRequest = (query: string, page: number) => JSON.stringify(_extension.getSearchRequest(query, page));
g.parseSearchResponse = (payload: string) => JSON.stringify(_extension.parseSearchResponse(payload));

g.getNovelDetailsRequest = (url: string) => JSON.stringify(_extension.getNovelDetailsRequest(url));
g.parseNovelDetails = (payload: string) => JSON.stringify(_extension.parseNovelDetails(payload));

g.getChapterListRequest = (url: string) => JSON.stringify(_extension.getChapterListRequest(url));
g.parseChapterList = (payload: string) => JSON.stringify(_extension.parseChapterList(payload));

g.getChapterTextRequest = (url: string) => JSON.stringify(_extension.getChapterTextRequest(url));
g.parseChapterText = (payload: string) => JSON.stringify(_extension.parseChapterText(payload));

g.EXTENSION_MANIFEST = {
  id: _extension.id,
  name: _extension.name,
  baseUrl: _extension.baseUrl,
  version: _extension.version,
  langs: _extension.langs,
  iconUrl: _extension.iconUrl,
};
