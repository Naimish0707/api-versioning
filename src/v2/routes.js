const express = require("express");
const { applyVersionMiddleware } = require("../middleware/versionMiddleware");
const { users, products } = require("../utils/store");
const { envelope, paginate, makeETag } = require("../utils/versionConfig");

const router = express.Router();
applyVersionMiddleware(router, "v2");

function selectFields(obj, fieldsParam) {
  if (!fieldsParam) return obj;
  const fields = fieldsParam.split(",").map(f => f.trim());
  return Object.fromEntries(Object.entries(obj).filter(([k]) => fields.includes(k)));
}

router.get("/users", (req, res) => {
  const { role, status, search, page = 1, limit = 10, fields } = req.query;

  let result = users.map(u => ({
    id:    u.id,
    name:  { first: u.firstName, last: u.lastName, full: `${u.firstName} ${u.lastName}` },
    email: u.email,
    age:   u.age,
    role:  u.role,
    status: u.status,
    address: u.address,
    createdAt: u.createdAt,
    _links: {
      self:     `/api/v2/users/${u.id}`,
      products: `/api/v2/users/${u.id}/activity`,
    },
  }));

  if (role)   result = result.filter(u => u.role === role);
  if (status) result = result.filter(u => u.status === status);
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(u =>
      u.name.full.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  }

  if (fields) result = result.map(u => selectFields(u, fields));

  const { items, meta } = paginate(result, Number(page), Number(limit));
  const etag = makeETag(items);

 
  if (req.headers["if-none-match"] === etag) return res.status(304).end();
  res.setHeader("ETag", etag);
  res.setHeader("Cache-Control", "public, max-age=30");

  res.json(envelope(items, { ...meta, version: "v2" }, {
    self:  `/api/v2/users?page=${page}&limit=${limit}`,
    next:  meta.hasNext ? `/api/v2/users?page=${Number(page)+1}&limit=${limit}` : null,
    prev:  meta.hasPrev ? `/api/v2/users?page=${Number(page)-1}&limit=${limit}` : null,
  }));
});

router.get("/users/:id", (req, res) => {
  const user = users.find(u => u.id === req.params.id);
  if (!user) {
    return res.status(404).json(envelope(null, { error: "User not found", code: "USER_NOT_FOUND" }));
  }
  const data = {
    id:    user.id,
    name:  { first: user.firstName, last: user.lastName, full: `${user.firstName} ${user.lastName}` },
    email: user.email,
    age:   user.age,
    role:  user.role,
    status: user.status,
    address: user.address,
    createdAt: user.createdAt,
    _links: { self: `/api/v2/users/${user.id}` },
  };
  const etag = makeETag(data);
  if (req.headers["if-none-match"] === etag) return res.status(304).end();
  res.setHeader("ETag", etag);
  res.json(envelope(data, { version: "v2" }));
});


router.get("/products", (req, res) => {
  const { category, search, active, page = 1, limit = 10, fields, sortBy = "name", sortOrder = "asc" } = req.query;

  let result = products.map(p => ({
    id:          p.id,
    name:        p.name,           
    price:       p.price,
    category:    p.category,
    stock:       p.stock,           
    rating:      p.rating,
    tags:        p.tags,
    active:      p.active,
    createdAt:   p.createdAt,
    _links: { self: `/api/v2/products/${p.id}` },
  }));

  if (category) result = result.filter(p => p.category === category);
  if (active !== undefined) result = result.filter(p => p.active === (active === "true"));
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(p => p.name.toLowerCase().includes(q) || p.tags.some(t => t.includes(q)));
  }

  // Sorting
  result.sort((a, b) => {
    const va = a[sortBy], vb = b[sortBy];
    const cmp = typeof va === "string" ? va.localeCompare(vb) : va - vb;
    return sortOrder === "desc" ? -cmp : cmp;
  });

  if (fields) result = result.map(p => selectFields(p, fields));

  const { items, meta } = paginate(result, Number(page), Number(limit));
  const etag = makeETag(items);
  if (req.headers["if-none-match"] === etag) return res.status(304).end();
  res.setHeader("ETag", etag);

  res.json(envelope(items, { ...meta, version: "v2" }, {
    self: `/api/v2/products?page=${page}&limit=${limit}`,
    next: meta.hasNext ? `/api/v2/products?page=${Number(page)+1}&limit=${limit}` : null,
    prev: meta.hasPrev ? `/api/v2/products?page=${Number(page)-1}&limit=${limit}` : null,
  }));
});

router.get("/products/:id", (req, res) => {
  const product = products.find(p => p.id === req.params.id);
  if (!product) {
    return res.status(404).json(envelope(null, { error: "Product not found", code: "PRODUCT_NOT_FOUND" }));
  }
  const data = { ...product, _links: { self: `/api/v2/products/${product.id}`, collection: "/api/v2/products" } };
  res.json(envelope(data, { version: "v2" }));
});

router.get("/status", (req, res) => {
  res.json(envelope({
    status:  "ok",
    version: "2.0.0",
    uptime:  Math.round(process.uptime()),
    memory:  Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + "MB",
  }, { version: "v2" }));
});

router.get("/search", (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json(envelope(null, { error: "q is required" }));
  const ql = q.toLowerCase();
  const matchUsers    = users.filter(u => `${u.firstName} ${u.lastName}`.toLowerCase().includes(ql) || u.email.includes(ql));
  const matchProducts = products.filter(p => p.name.toLowerCase().includes(ql) || p.tags.some(t => t.includes(ql)));
  res.json(envelope({ users: matchUsers.map(u => ({ id:u.id, name:`${u.firstName} ${u.lastName}`, email:u.email })),
                      products: matchProducts.map(p => ({ id:p.id, name:p.name, price:p.price })) },
                    { totalCount: matchUsers.length + matchProducts.length, query: q }));
});

router.use("*", (req, res) => {
  res.status(404).json(envelope(null, {
    error:   "Not Found",
    version: "v2",
    suggestion: "Check /api/v2/users or /api/v2/products",
  }));
});

module.exports = router;
