// ─────────────────────────────────────────────────────────
// Version middleware stack
// 1. versionDetect   — resolve version from URL / header / query
// 2. deprecationWarn — inject Deprecation headers + log
// 3. sunsetBlock     — hard 410 if version is sunset
// 4. versionHeaders  — attach standard API-Version headers
// 5. requestLogger   — track every request in analytics
// 6. rateLimitCheck  — per-version rate limit simulation
// ─────────────────────────────────────────────────────────
const { getConfig, isDeprecated, isSunset } = require("../utils/versionConfig");
const { logRequest, bumpVersion, logDeprecation } = require("../utils/store");

// ── 1. Detect which version is being used ────────────────
// Priority: URL path > Accept-Version header > API-Version header > query param ?v=
function versionDetect(req, res, next) {
  // From URL (most reliable — /api/v1/... or /api/v2/...)
  const urlMatch = req.path.match(/\/api\/(v\d+)\//i) ||
                   req.baseUrl?.match(/\/(v\d+)/i);
  if (urlMatch) { req.apiVersion = urlMatch[1].toLowerCase(); return next(); }

  // From custom header
  const headerV = req.headers["accept-version"] || req.headers["api-version"];
  if (headerV) { req.apiVersion = headerV.toLowerCase().startsWith("v") ? headerV.toLowerCase() : "v" + headerV; return next(); }

  // From query param ?v=2 or ?version=v1
  const qv = req.query.v || req.query.version;
  if (qv) { req.apiVersion = qv.toLowerCase().startsWith("v") ? qv.toLowerCase() : "v" + qv; return next(); }

  req.apiVersion = null;
  next();
}

// ── 2. Deprecation warning headers ───────────────────────
function deprecationWarn(req, res, next) {
  const v      = req.apiVersion;
  const config = getConfig(v);
  if (!config || !isDeprecated(v)) return next();

  const sunsetDate = new Date(config.sunsetAt);
  const daysLeft   = Math.ceil((sunsetDate - Date.now()) / 86400000);

  // RFC 8594 Deprecation header
  res.setHeader("Deprecation", `date="${config.deprecatedAt}"`);
  res.setHeader("Sunset",      sunsetDate.toUTCString());
  res.setHeader("Warning",     `299 - "${config.warning}"`);
  res.setHeader("Link",        `</api/${config.migrateTo}/docs>; rel="successor-version"`);
  res.setHeader("X-API-Deprecated",  "true");
  res.setHeader("X-API-Sunset-Date", config.sunsetAt);
  res.setHeader("X-API-Migrate-To",  config.migrateTo || "");
  res.setHeader("X-Days-Until-Sunset", daysLeft.toString());

  // Log the deprecation hit
  logDeprecation({
    version:  v,
    path:     req.path,
    method:   req.method,
    ip:       req.ip,
    ua:       req.headers["user-agent"] || "",
    daysLeft,
  });

  next();
}

// ── 3. Sunset blocker — hard stop ────────────────────────
function sunsetBlock(req, res, next) {
  const v = req.apiVersion;
  if (!v || !isSunset(v)) return next();
  const config = getConfig(v);
  res.status(410).json({
    error:      "Gone",
    code:       "API_VERSION_SUNSET",
    message:    `API ${v} has been permanently removed as of ${config.sunsetAt}.`,
    migrateTo:  config.migrateTo,
    docsUrl:    config.docsUrl,
    suggestion: `Please upgrade to /api/${config.migrateTo}`,
  });
}

// ── 4. Standard version response headers ────────────────
function versionHeaders(version) {
  return (req, res, next) => {
    const config = getConfig(version);
    res.setHeader("X-API-Version",          version);
    res.setHeader("X-API-Release-Date",     config?.releasedAt || "");
    res.setHeader("X-API-Status",           config?.status     || "unknown");
    res.setHeader("X-API-Docs",             config?.docsUrl    || "");
    res.setHeader("Access-Control-Expose-Headers",
      "X-API-Version, X-API-Status, Deprecation, Sunset, Warning, X-RateLimit-Limit, X-RateLimit-Remaining");
    next();
  };
}

// ── 5. Request logger ────────────────────────────────────
function requestLogger(version) {
  return (req, res, next) => {
    bumpVersion(version);
    const start = Date.now();
    res.on("finish", () => {
      logRequest({
        version,
        method:  req.method,
        path:    req.path,
        status:  res.statusCode,
        ms:      Date.now() - start,
        ip:      req.ip || "unknown",
        ua:      (req.headers["user-agent"] || "").slice(0, 80),
        query:   JSON.stringify(req.query),
        deprecated: isDeprecated(version),
      });
    });
    next();
  };
}

// ── 6. Per-version simulated rate limiter ────────────────
// v1: 30 req/min  |  v2: 120 req/min
const limits    = { v1: 30, v2: 120 };
const rateStore = {};

function rateLimitCheck(version) {
  return (req, res, next) => {
    const limit  = limits[version] || 60;
    const key    = `${version}:${req.ip}`;
    const now    = Date.now();
    const window = 60 * 1000;

    if (!rateStore[key]) rateStore[key] = { count: 0, reset: now + window };
    if (now > rateStore[key].reset)   rateStore[key] = { count: 0, reset: now + window };
    rateStore[key].count++;

    const remaining = Math.max(0, limit - rateStore[key].count);
    const resetSec  = Math.ceil((rateStore[key].reset - now) / 1000);

    res.setHeader("X-RateLimit-Limit",     limit);
    res.setHeader("X-RateLimit-Remaining", remaining);
    res.setHeader("X-RateLimit-Reset",     resetSec);

    if (rateStore[key].count > limit) {
      return res.status(429).json({
        error:   "Too Many Requests",
        code:    "RATE_LIMIT_EXCEEDED",
        message: `${version} allows ${limit} requests/minute. Upgrade to a higher version for increased limits.`,
        retryAfter: resetSec,
      });
    }
    next();
  };
}

// ── Compose all middleware for a version ──────────────────
function applyVersionMiddleware(router, version) {
  router.use(versionHeaders(version));
  router.use(requestLogger(version));
  router.use(rateLimitCheck(version));
}

module.exports = { versionDetect, deprecationWarn, sunsetBlock, versionHeaders, requestLogger, rateLimitCheck, applyVersionMiddleware };
