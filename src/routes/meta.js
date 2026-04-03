// ─────────────────────────────────────────────────────────
// Meta / documentation / analytics routes
// Mounted at root — not versioned
// ─────────────────────────────────────────────────────────
const express = require("express");
const { getAllVersions, getSupportedVersions, getConfig } = require("../utils/versionConfig");
const { getLogs, getVersionHits, getDeprecationLog } = require("../utils/store");

const router = express.Router();

// ── GET /api/versions — version registry ─────────────────
router.get("/api/versions", (req, res) => {
  res.json({
    supported: getSupportedVersions(),
    current:   "v2",
    deprecated: ["v1"],
    versions:  getAllVersions().map(v => ({
      label:        v.label,
      version:      v.version,
      status:       v.status,
      releasedAt:   v.releasedAt,
      deprecatedAt: v.deprecatedAt,
      sunsetAt:     v.sunsetAt,
      migrateTo:    v.migrateTo,
      docsUrl:      v.docsUrl,
      features:     v.features,
    })),
  });
});

// ── GET /api/changelog — what changed between versions ────
router.get("/api/changelog", (req, res) => {
  res.json({
    versions: [
      {
        version: "2.0.0", label: "v2", date: "2024-01-01", type: "major",
        breaking: true,
        changes: [
          { type: "breaking", description: "User `name` (string) split into `name.first`, `name.last`, `name.full`" },
          { type: "breaking", description: "Products endpoint renamed from `/items` to `/products`" },
          { type: "breaking", description: "Product `title` field renamed to `name`" },
          { type: "breaking", description: "Product `inStock` (boolean) changed to `stock` (integer)" },
          { type: "breaking", description: "All list responses now wrapped in `{ data, meta, links }` envelope" },
          { type: "feature",  description: "Cursor-based pagination on all list endpoints" },
          { type: "feature",  description: "Field selection via `?fields=id,name,email`" },
          { type: "feature",  description: "ETag caching headers on all GET endpoints" },
          { type: "feature",  description: "Cross-resource `GET /api/v2/search?q=` endpoint" },
          { type: "feature",  description: "HATEOAS `_links` on every resource" },
          { type: "feature",  description: "Higher rate limits: 30/min → 120/min" },
          { type: "improvement", description: "Structured error objects with `code` field" },
          { type: "improvement", description: "Sorting on list endpoints via `?sortBy=&sortOrder=`" },
        ],
      },
      {
        version: "1.0.0", label: "v1", date: "2023-06-01", type: "initial",
        breaking: false,
        changes: [
          { type: "feature", description: "Initial release: GET /users, GET /items" },
          { type: "feature", description: "Simple filter support on list endpoints" },
        ],
      },
    ],
  });
});

// ── GET /api/migration-guide — v1→v2 guide ───────────────
router.get("/api/migration-guide", (req, res) => {
  res.json({
    from: "v1", to: "v2",
    summary: "v1 is deprecated. Migrate before 2025-01-01.",
    steps: [
      { step: 1, title: "Update base URL",        before: "/api/v1/",  after: "/api/v2/" },
      { step: 2, title: "User name field",         before: "user.name (string)",              after: "user.name.full (or .first / .last)" },
      { step: 3, title: "Products endpoint",       before: "GET /api/v1/items",               after: "GET /api/v2/products" },
      { step: 4, title: "Product title field",     before: "product.title",                   after: "product.name" },
      { step: 5, title: "Product stock field",     before: "product.inStock (boolean)",       after: "product.stock (integer)" },
      { step: 6, title: "Handle response envelope",before: "res.body = [ ... ]",              after: "res.body.data = [ ... ]" },
      { step: 7, title: "Add pagination params",   before: "(no pagination)",                 after: "?page=1&limit=10" },
      { step: 8, title: "Read rate limit headers", before: "(no limit headers)",              after: "X-RateLimit-Limit / Remaining / Reset" },
    ],
    codeExamples: {
      v1: `// v1 (deprecated)\nconst res = await fetch('/api/v1/users');\nconst users = await res.json(); // bare array\nconst name = users[0].name;     // "Alice Johnson"`,
      v2: `// v2 (current)\nconst res = await fetch('/api/v2/users?page=1&limit=10');\nconst { data, meta } = await res.json();\nconst name = data[0].name.full; // "Alice Johnson"`,
    },
  });
});

// ── GET /api/analytics — version usage stats ─────────────
router.get("/api/analytics", (req, res) => {
  const hits = getVersionHits();
  const logs = getLogs(200);
  const dep  = getDeprecationLog(50);

  const byVersion = {};
  logs.forEach(l => {
    if (!byVersion[l.version]) byVersion[l.version] = { total:0, errors:0, avgMs:0, msList:[] };
    byVersion[l.version].total++;
    if (l.status >= 400) byVersion[l.version].errors++;
    byVersion[l.version].msList.push(l.ms || 0);
  });
  Object.values(byVersion).forEach(v => {
    v.avgMs = v.msList.length ? Math.round(v.msList.reduce((a,b)=>a+b,0)/v.msList.length) : 0;
    delete v.msList;
  });

  const endpointHits = {};
  logs.forEach(l => {
    const key = `${l.method} ${l.path}`;
    endpointHits[key] = (endpointHits[key] || 0) + 1;
  });
  const topEndpoints = Object.entries(endpointHits)
    .sort((a,b) => b[1]-a[1]).slice(0,10)
    .map(([endpoint, count]) => ({ endpoint, count }));

  res.json({
    versionHits:    hits,
    byVersion,
    topEndpoints,
    deprecationHits: dep.length,
    recentDeprecationHits: dep.slice(0, 5),
    totalRequests:  logs.length,
  });
});

// ── GET /api/deprecation-log ──────────────────────────────
router.get("/api/deprecation-log", (req, res) => {
  res.json({ log: getDeprecationLog(50), count: getDeprecationLog().length });
});

// ── GET /api/logs ─────────────────────────────────────────
router.get("/api/logs", (req, res) => {
  const { version, limit = 50 } = req.query;
  res.json({ logs: getLogs(Number(limit), version), count: getLogs(500).length });
});

// ── Version negotiation middleware (header/query) ─────────
// If client uses header-based versioning, redirect to correct URL
router.use("/api/:resource*", (req, res, next) => {
  const v = req.headers["api-version"] || req.headers["accept-version"];
  if (v && !req.path.match(/^\/(v1|v2)\//)) {
    const ver = v.toLowerCase().startsWith("v") ? v.toLowerCase() : "v" + v;
    const newPath = req.path.replace(/^\/api\//, `/api/${ver}/`);
    return res.redirect(307, newPath);
  }
  next();
});

module.exports = router;
