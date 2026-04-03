// ─────────────────────────────────────────────────────────
// Central version registry — single source of truth
// All version metadata, deprecation dates & migration hints
// ─────────────────────────────────────────────────────────

const VERSIONS = {
  v1: {
    version:       "1.0.0",
    label:         "v1",
    status:        "deprecated",          // active | deprecated | sunset
    releasedAt:    "2023-06-01",
    deprecatedAt:  "2024-01-01",
    sunsetAt:      "2025-01-01",          // when it will be removed
    migrateTo:     "v2",
    docsUrl:       "/docs/v1",
    changelogUrl:  "/changelog#v1",
    warning:       "API v1 is deprecated and will be removed on 2025-01-01. Migrate to v2.",
    features: ["Basic CRUD", "Flat user object", "No pagination", "Simple filters"],
    breakingChangesInNext: [
      "User object restructured: name split into firstName/lastName",
      "Products endpoint moved to /products (was /items)",
      "Pagination required on all list endpoints",
      "Response envelope added: { data, meta, links }",
    ],
  },
  v2: {
    version:       "2.0.0",
    label:         "v2",
    status:        "active",
    releasedAt:    "2024-01-01",
    deprecatedAt:  null,
    sunsetAt:      null,
    migrateTo:     null,
    docsUrl:       "/docs/v2",
    changelogUrl:  "/changelog#v2",
    warning:       null,
    features: ["Structured responses", "Cursor pagination", "Nested resources", "Field selection", "Rate limit headers", "ETag caching"],
    breakingChangesInNext: [],
  },
};

// ── Version lifecycle helpers ─────────────────────────────
function isDeprecated(v)  { return VERSIONS[v]?.status === "deprecated"; }
function isSunset(v)      { return VERSIONS[v]?.status === "sunset"; }
function isActive(v)      { return VERSIONS[v]?.status === "active"; }
function getConfig(v)     { return VERSIONS[v] || null; }
function getAllVersions()  { return Object.values(VERSIONS); }
function getSupportedVersions() { return Object.keys(VERSIONS).filter(v => VERSIONS[v].status !== "sunset"); }

// ── Standard response envelope ────────────────────────────
function envelope(data, meta = {}, links = {}) {
  return { data, meta: { ...meta, timestamp: new Date().toISOString() }, links };
}

// ── Pagination helper ─────────────────────────────────────
function paginate(arr, page = 1, limit = 10) {
  const total  = arr.length;
  const start  = (page - 1) * limit;
  const items  = arr.slice(start, start + limit);
  const pages  = Math.ceil(total / limit);
  return {
    items,
    meta: { total, page, limit, pages, hasNext: page < pages, hasPrev: page > 1 },
  };
}

// ── ETag generator ────────────────────────────────────────
function makeETag(data) {
  const str = JSON.stringify(data);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return `"${Math.abs(hash).toString(16)}"`;
}

module.exports = { VERSIONS, isDeprecated, isSunset, isActive, getConfig, getAllVersions, getSupportedVersions, envelope, paginate, makeETag };
