import { expect, test, describe } from "bun:test";
import * as parser from "./parser";
import { SutoriRequest } from "../_base/extension-interface";

const BASE_URL = "https://novelbuddy.com";

// Helper function to fetch real HTML during tests
async function fetchHtml(req: SutoriRequest): Promise<string> {
  const response = await fetch(req.url, {
    method: req.method || "GET",
    headers: req.headers,
    body: req.body,
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${req.url}: ${response.status}`);
  }
  return await response.text();
}

describe("NovelBuddy Extension Parser", () => {
  test("parseBrowseResponse", async () => {
    // 1. Emulate getBrowseRequest
    const req: SutoriRequest = {
      url: `${BASE_URL}/home?page=1`,
      method: "GET",
    };
    
    // 2. Fetch live HTML
    const html = await fetchHtml(req);
    
    // 3. Emulate parseBrowseResponse
    const results = parser.parseSearchResults(html, BASE_URL);
    
    expect(results).toBeArray();
    expect(results.length).toBeGreaterThan(0);
    
    const first = results[0];
    expect(first.title).toBeString();
    expect(first.url).toStartWith("/");
    expect(first.coverUrl).toStartWith("http");
  });

  test("parseSearchResponse", async () => {
    const req: SutoriRequest = {
      url: `${BASE_URL}/search?q=solo&page=1`,
      method: "GET",
    };
    const html = await fetchHtml(req);
    const results = parser.parseSearchResults(html, BASE_URL);
    
    expect(results).toBeArray();
    expect(results.length).toBeGreaterThan(0);
  });

  test("parseNovelDetails & parseChapterList", async () => {
    // We fetch search first to dynamically get a valid novel URL
    const searchReq: SutoriRequest = { url: `${BASE_URL}/search?q=magic&page=1`, method: "GET" };
    const searchHtml = await fetchHtml(searchReq);
    const results = parser.parseSearchResults(searchHtml, BASE_URL);
    expect(results.length).toBeGreaterThan(0);
    
    const novelUrl = `${BASE_URL}${results[0].url}`;
    
    // Fetch Novel Details
    const detailsReq: SutoriRequest = { url: novelUrl, method: "GET" };
    const detailsHtml = await fetchHtml(detailsReq);
    const details = parser.parseNovelDetails(detailsHtml, BASE_URL);
    
    expect(details.title).toBeString();
    expect(details.author).toBeString();
    expect(details.coverUrl).toStartWith("http");
    expect(details.genres).toBeArray();
    expect(["Ongoing", "Completed", "Hiatus", "Unknown"]).toContain(details.status);
    
    // Fetch Chapters
    const chapters = parser.parseChapterList(detailsHtml);
    expect(chapters).toBeArray();
    if (chapters.length > 0) {
      expect(chapters[0].title).toBeString();
      expect(chapters[0].url).toBeString();
    }
  }, 15000); // Higher timeout for multiple requests
});
