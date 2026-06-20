# Sutori Extensions

> JavaScript scraper extensions for the [Sutori](https://github.com/phuzle/Sutori) Web Novel Reader.

Each extension is a self-contained JavaScript module that parses a specific novel website. The Flutter app downloads these scripts and executes them inside a sandboxed QuickJS environment via `flutter_js`.

---

## Repository Structure

```
sutori-extensions/
├── src/
│   ├── _base/
│   │   └── extension-interface.js   # Base class + JSDoc contract types
│   └── novelbuddy/
│       ├── index.js                 # NovelBuddy scraper implementation
│       └── manifest.json            # Extension metadata
├── dist/                            # Compiled single-file bundles (auto-generated)
│   └── novelbuddy.js
├── index.json                       # Extension registry (auto-generated)
├── package.json
├── bunfig.toml
├── build.js                         # Bun-native build runner
└── README.md
```

---

## The Contract

Every extension **must** expose these global functions, callable from the QuickJS sandbox:

```javascript
// Parse novel metadata from the detail page HTML
function getNovelDetails(rawHtml: string): string  // → JSON NovelDetails

// Parse the full chapter list from the detail page HTML
function getChapterList(rawHtml: string): string   // → JSON ChapterItem[]

// Extract clean paragraph text from a chapter reading page
function getChapterText(rawHtml: string): string   // → JSON string[]

// Parse search results listing
function getSearchResults(rawHtml: string, query: string): string  // → JSON SearchResult[]

// Build URLs (called before Dio fetches the page)
function buildSearchUrl(query: string, page: number): string
function buildLatestUrl(page: number): string
function buildBrowseUrl(page: number): string
```

### Return Types

```typescript
type NovelDetails = {
  title: string;
  author: string;
  coverUrl: string;
  summary: string;
  status: "Ongoing" | "Completed" | "Hiatus" | "Unknown";
  genres: string[];
};

type ChapterItem = {
  title: string;
  url: string;   // relative or absolute URL to the chapter page
  date?: string; // optional ISO date string
};

type SearchResult = {
  title: string;
  url: string;       // relative URL to novel detail page
  coverUrl: string;
  summary?: string;
};
```

---

## How the Flutter App Uses Extensions

```
User taps "Search" in Sutori
        │
        ▼
Extension.buildSearchUrl(query, page)
        │
        ▼
Dio fetches HTML with browser User-Agent headers
        │
        ▼
Raw HTML passed into QuickJS sandbox
        │
        ▼
Extension.getSearchResults(rawHtml, query) → JSON
        │
        ▼
Flutter renders the parsed results
```

---

## Building

```bash
# Install dependencies
bun install

# Build all extensions → dist/
bun run build

# Watch mode (rebuilds on file change)
bun run build --watch

# Clean dist/
bun run clean
```

### Build Output

- Each `src/<name>/index.js` → `dist/<name>.js` (IIFE bundle, all deps inlined)
- `index.json` is auto-updated with version, scriptUrl, and metadata

---

## Creating a New Extension

1. Create a new folder: `src/<source-id>/`
2. Add `manifest.json`:
   ```json
   {
     "id": "my-source",
     "name": "My Source",
     "version": "1.0.0",
     "lang": "en",
     "baseUrl": "https://my-source.com"
   }
   ```
3. Add `index.js` extending `SutoriExtension`:
   ```javascript
   import * as cheerio from "cheerio";
   import { SutoriExtension } from "../_base/extension-interface.js";

   class MySourceExtension extends SutoriExtension {
     get id() { return "my-source"; }
     get name() { return "My Source"; }
     get baseUrl() { return "https://my-source.com"; }

     getNovelDetails(rawHtml) { /* ... */ }
     getChapterList(rawHtml)  { /* ... */ }
     getChapterText(rawHtml)  { /* ... */ }
     getSearchResults(rawHtml, query) { /* ... */ }
     buildSearchUrl(query, page) { return `${this.baseUrl}/search?q=${encodeURIComponent(query)}&p=${page}`; }
   }

   const _ext = new MySourceExtension();
   function getNovelDetails(h) { return _ext.getNovelDetails(h); }
   function getChapterList(h)  { return _ext.getChapterList(h); }
   function getChapterText(h)  { return _ext.getChapterText(h); }
   function getSearchResults(h, q) { return _ext.getSearchResults(h, q); }
   function buildSearchUrl(q, p) { return _ext.buildSearchUrl(q, p); }
   ```
4. Run `bun run build` — the new extension is bundled and added to `index.json`.

---

## Available Extensions

| ID | Name | Language | Status |
|----|------|----------|--------|
| `novelbuddy` | NovelBuddy | English | ✅ Active |

---

## License

MIT © [Phuzle](https://github.com/phuzle)
