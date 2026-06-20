/**
 * Sutori Extension Interface
 * ==========================
 * Base class and JSDoc contract types for all Sutori scrapers.
 *
 * Every extension MUST implement these three functions:
 *   - getNovelDetails(rawHtml) → JSON string of NovelDetails
 *   - getChapterList(rawHtml)  → JSON string of ChapterItem[]
 *   - getChapterText(rawHtml)  → JSON string of string[]
 *
 * The Flutter app calls these functions via the QuickJS sandbox,
 * passing raw HTML fetched natively via Dio HTTP client.
 */

/**
 * @typedef {Object} NovelDetails
 * @property {string} title        - Novel title
 * @property {string} author       - Author name
 * @property {string} coverUrl     - Absolute URL to cover image
 * @property {string} summary      - Full description/synopsis text
 * @property {'Ongoing'|'Completed'|'Hiatus'|'Unknown'} status
 * @property {string[]} genres     - Genre tag array
 */

/**
 * @typedef {Object} ChapterItem
 * @property {string} title        - Chapter title/name
 * @property {string} url          - Relative or absolute chapter URL
 * @property {string} [date]       - Optional ISO date string of release
 */

/**
 * @typedef {Object} SearchResult
 * @property {string} title        - Novel title
 * @property {string} url          - Relative URL to novel detail page
 * @property {string} coverUrl     - Cover image URL
 * @property {string} [summary]    - Optional brief description
 */

/**
 * Base extension class. All extensions should extend this.
 */
export class SutoriExtension {
  /** @type {string} Unique source identifier, e.g. 'novelbuddy' */
  get id() {
    throw new Error("Extension must define a unique id");
  }

  /** @type {string} Display name */
  get name() {
    throw new Error("Extension must define a name");
  }

  /** @type {string} Base URL of the source site */
  get baseUrl() {
    throw new Error("Extension must define a baseUrl");
  }

  /** @type {string} Semantic version, e.g. '1.0.0' */
  get version() {
    return "1.0.0";
  }

  /** @type {string} ISO 639-1 language code, e.g. 'en' */
  get lang() {
    return "en";
  }

  /**
   * Parse novel metadata from the novel detail page HTML.
   * @param {string} rawHtml - Full HTML of the novel's detail page
   * @returns {string} JSON stringified NovelDetails
   */
  getNovelDetails(rawHtml) {
    throw new Error("getNovelDetails() must be implemented");
  }

  /**
   * Parse the full chapter list from the novel detail page HTML.
   * @param {string} rawHtml - Full HTML of the novel's detail page
   * @returns {string} JSON stringified ChapterItem[]
   */
  getChapterList(rawHtml) {
    throw new Error("getChapterList() must be implemented");
  }

  /**
   * Extract clean paragraph text from a chapter page HTML.
   * Remove ads, scripts, navigation elements, and formatting noise.
   * @param {string} rawHtml - Full HTML of the chapter reading page
   * @returns {string} JSON stringified string[] of paragraph texts
   */
  getChapterText(rawHtml) {
    throw new Error("getChapterText() must be implemented");
  }

  /**
   * Search for novels by query string.
   * @param {string} rawHtml - Full HTML of the search results page
   * @param {string} query   - The original search query (for reference)
   * @returns {string} JSON stringified SearchResult[]
   */
  getSearchResults(rawHtml, query) {
    throw new Error("getSearchResults() must be implemented");
  }

  /**
   * Build the full search URL for a given query.
   * The Flutter app fetches this URL and passes the HTML to getSearchResults().
   * @param {string} query - User search term
   * @param {number} [page=1] - Page number for pagination
   * @returns {string} Full search URL
   */
  buildSearchUrl(query, page = 1) {
    throw new Error("buildSearchUrl() must be implemented");
  }

  /**
   * Build the full URL for a novel detail page.
   * @param {string} slug - Novel slug or path
   * @returns {string} Full URL
   */
  buildNovelUrl(slug) {
    return `${this.baseUrl}/${slug}`;
  }

  /**
   * Build the full URL for a chapter page.
   * @param {string} chapterUrl - Relative or absolute chapter URL
   * @returns {string} Full URL
   */
  buildChapterUrl(chapterUrl) {
    if (chapterUrl.startsWith("http")) return chapterUrl;
    return `${this.baseUrl}${chapterUrl.startsWith("/") ? "" : "/"}${chapterUrl}`;
  }
}
