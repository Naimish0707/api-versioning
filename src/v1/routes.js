// ─────────────────────────────────────────────────────────
// API v1 — DEPRECATED (sunsets 2025-01-01)
// Flat structure, no pagination, simple responses
// Intentionally "older" shape to show migration contrast
// ─────────────────────────────────────────────────────────
const express = require("express");
const { applyVersionMiddleware } = require("../middleware/versionMiddleware");
const { users, products } = require("../utils/store");

const router = express.Router();
applyVersionMiddleware(router, "v1");

// ── GET /api/v1/users ─────────────────────────────────────
// v1: Returns flat name, no pagination, no envelope
router.get("/users", (req, res) => {
  const { role, status } = req.query;
  let result = users.map(u => ({
    id:        u.id,
    name:      `${u.firstName} ${u.lastName}`,   // v1 uses full name string
    email:     u.email,
    role:      u.role,
    status:    u.status,
    createdAt: u.createdAt,
  }));
  if (role)   result = result.filter(u => u.role === role);
  if (status) result = result.filter(u => u.status === status);
  res.json(result);  // v1: bare array, no envelope
});

// ── GET /api/v1/users/:id ─────────────────────────────────
router.get("/users/:id", (req, res) => {
  const user = users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({
    id:        user.id,
    name:      `${user.firstName} ${user.lastName}`,
    email:     user.email,
    role:      user.role,
    status:    user.status,
    createdAt: user.createdAt,
  });
});

// ── GET /api/v1/items ─────────────────────────────────────
// v1 used "/items" (renamed to "/products" in v2)
router.get("/items", (req, res) => {
  const { category } = req.query;
  let result = products
    .filter(p => p.active)
    .map(p => ({
      id:       p.id,
      title:    p.name,        // v1 used "title" (renamed to "name" in v2)
      price:    p.price,
      category: p.category,
      inStock:  p.stock > 0,  // v1 used boolean (v2 returns actual count)
    }));
  if (category) result = result.filter(p => p.category === category);
  res.json(result);
});

// ── GET /api/v1/items/:id ─────────────────────────────────
router.get("/items/:id", (req, res) => {
  const product = products.find(p => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: "Item not found" });
  res.json({
    id:       product.id,
    title:    product.name,
    price:    product.price,
    category: product.category,
    inStock:  product.stock > 0,
  });
});

// ── GET /api/v1/status ────────────────────────────────────
router.get("/status", (req, res) => {
  res.json({ status: "ok", version: "1.0.0", uptime: Math.round(process.uptime()) });
});

// ── v1-only legacy endpoint ───────────────────────────────
router.get("/ping", (req, res) => {
  res.json({ pong: true, message: "This endpoint does not exist in v2." });
});

// ── Catch-all for unknown v1 routes ──────────────────────
router.use("*", (req, res) => {
  res.status(404).json({
    error:      "Not Found",
    version:    "v1",
    suggestion: "Check /api/v1/users or /api/v1/items",
  });
});

module.exports = router;
