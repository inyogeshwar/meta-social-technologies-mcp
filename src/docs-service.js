/**
 * Offline Meta Developer Documentation Search & Reader
 * Indexes all Markdown files in docs/meta-api-reference/ (74+ official Meta docs)
 */

const fs = require('fs');
const path = require('path');

const DOCS_ROOT = path.resolve(__dirname, '..', 'docs', 'meta-api-reference');

/**
 * Decode common HTML entities found in mirrored Meta Markdown HTML-wrapped pages.
 * @param {string} str
 * @returns {string}
 */
function decodeHtmlEntities(str) {
  return String(str)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#123;/g, '{')
    .replace(/&#125;/g, '}')
    .replace(/&#064;/g, '@')
    .replace(/&#64;/g, '@')
    .replace(/&amp;/g, '&');
}

/**
 * Strip the `<pre data-testid="developer-docs-markdown-page">...</pre>` HTML wrapper if present.
 * @param {string} raw
 * @returns {string}
 */
function stripMetaHtmlWrapper(raw) {
  const match = raw.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  const content = match ? match[1] : raw;
  return decodeHtmlEntities(content).trim();
}

/**
 * Recursively collect all `.md` files under DOCS_ROOT.
 * @returns {string[]} Relative paths with forward slashes
 */
function listDocFiles() {
  if (!fs.existsSync(DOCS_ROOT)) return [];
  const results = [];

  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        const rel = path.relative(DOCS_ROOT, fullPath).replace(/\\/g, '/');
        results.push(rel);
      }
    }
  }

  walk(DOCS_ROOT);
  return results.sort();
}

/**
 * Extract first Markdown `# Title` from clean content.
 * @param {string} cleanContent
 * @param {string} fallback
 * @returns {string}
 */
function extractTitle(cleanContent, fallback) {
  const line = cleanContent.split(/\r?\n/).find((l) => l.trim().startsWith('# '));
  return line ? line.replace(/^#\s+/, '').trim() : fallback;
}

/**
 * Search mirrored Meta developer documentation locally.
 * @param {object} params
 * @param {string} params.query
 * @param {string} [params.category] - Optional path prefix filter (e.g. "mcp", "instagram-platform/webhooks")
 * @param {number} [params.limit=10]
 */
function searchMetaDocs({ query, category, limit = 10 }) {
  const cleanQuery = (query || '').trim().toLowerCase();
  if (!cleanQuery) {
    throw new Error('query is required to search Meta documentation.');
  }

  const terms = cleanQuery.split(/\s+/).filter(Boolean);
  const maxResults = Math.min(Math.max(Number(limit) || 10, 1), 25);
  const files = listDocFiles().filter((rel) => {
    if (rel === 'INDEX.md' || rel === 'README.md') return false;
    if (category && !rel.toLowerCase().includes(category.toLowerCase())) return false;
    return true;
  });

  const scored = [];
  for (const rel of files) {
    const fullPath = path.join(DOCS_ROOT, rel);
    const clean = stripMetaHtmlWrapper(fs.readFileSync(fullPath, 'utf8'));
    const lower = clean.toLowerCase();
    const title = extractTitle(clean, rel);
    const titleLower = title.toLowerCase();
    const pathLower = rel.toLowerCase();

    let score = 0;
    if (lower.includes(cleanQuery)) score += 10;
    if (titleLower.includes(cleanQuery)) score += 15;
    if (pathLower.includes(cleanQuery)) score += 12;

    let matchedTerms = 0;
    for (const term of terms) {
      if (lower.includes(term)) {
        matchedTerms++;
        score += 3;
      }
      if (titleLower.includes(term)) score += 6;
      if (pathLower.includes(term)) score += 5;
    }

    if (matchedTerms === 0) continue;

    // Extract a short snippet around first term hit
    const lines = clean.split(/\r?\n/);
    let snippetLineIdx = lines.findIndex((l) => terms.some((t) => l.toLowerCase().includes(t)));
    if (snippetLineIdx < 0) snippetLineIdx = 0;
    const start = Math.max(0, snippetLineIdx - 1);
    const end = Math.min(lines.length, snippetLineIdx + 3);
    const snippet = lines.slice(start, end).join('\n').slice(0, 350);

    scored.push({
      doc_path: rel,
      title,
      score,
      matched_terms: matchedTerms,
      official_url: `https://developers.facebook.com/documentation/${rel}`,
      snippet
    });
  }

  scored.sort((a, b) => b.score - a.score || a.doc_path.localeCompare(b.doc_path));

  return {
    query,
    category: category || null,
    total_indexed_docs: files.length,
    total_matches: scored.length,
    results: scored.slice(0, maxResults)
  };
}

/**
 * Read a local Meta documentation file cleanly (with path-traversal protection and pagination).
 * @param {object} params
 * @param {string} params.doc_path
 * @param {number} [params.start_line=1]
 * @param {number} [params.max_lines=200]
 */
function readMetaDoc({ doc_path, start_line = 1, max_lines = 200 }) {
  if (!doc_path || typeof doc_path !== 'string') {
    throw new Error('doc_path is required (e.g. "mcp/devtools-mcp.md" or "instagram-platform/content-publishing.md").');
  }

  const normalized = doc_path.replace(/^docs\/meta-api-reference\//i, '').replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(DOCS_ROOT, normalized);

  if (!resolved.startsWith(DOCS_ROOT + path.sep) && resolved !== DOCS_ROOT) {
    throw new Error('Access denied: doc_path must stay inside docs/meta-api-reference/.');
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error(`Document not found: ${normalized}. Use search_meta_docs to find valid doc_path values.`);
  }

  const clean = stripMetaHtmlWrapper(fs.readFileSync(resolved, 'utf8'));
  const lines = clean.split(/\r?\n/);
  const start = Math.max(1, Number(start_line) || 1);
  const count = Math.min(Math.max(1, Number(max_lines) || 200), 400);
  const slice = lines.slice(start - 1, start - 1 + count);
  const nextLine = start - 1 + slice.length + 1;

  return {
    doc_path: normalized,
    title: extractTitle(clean, normalized),
    official_url: `https://developers.facebook.com/documentation/${normalized}`,
    start_line: start,
    returned_lines: slice.length,
    total_lines: lines.length,
    has_more: nextLine <= lines.length,
    next_start_line: nextLine <= lines.length ? nextLine : null,
    content: slice.join('\n')
  };
}

module.exports = {
  DOCS_ROOT,
  decodeHtmlEntities,
  stripMetaHtmlWrapper,
  listDocFiles,
  searchMetaDocs,
  readMetaDoc
};
