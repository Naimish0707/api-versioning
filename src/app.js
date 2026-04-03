require("dotenv").config();
const express = require("express");
const cors    = require("cors");
const helmet  = require("helmet");
const morgan  = require("morgan");
const path    = require("path");

const { versionDetect, deprecationWarn, sunsetBlock } = require("./middleware/versionMiddleware");
const v1Routes   = require("./v1/routes");
const v2Routes   = require("./v2/routes");
const metaRoutes = require("./routes/meta");

const app = express();

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "../views"));
app.set("trust proxy", 1);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ exposedHeaders: ["X-API-Version","X-API-Status","Deprecation","Sunset","Warning","X-RateLimit-Limit","X-RateLimit-Remaining","ETag"] }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));


app.use(versionDetect);     
app.use(deprecationWarn);    
app.use(sunsetBlock);       


app.use("/api/v1", v1Routes);
app.use("/api/v2", v2Routes);

// ── Meta / docs / analytics ───────────────────────────────
app.use("/", metaRoutes);

app.get("/", (req, res) => res.render("index"));

app.use((req, res) => {
  res.status(404).json({
    error:   "Not Found",
    message: `No route matched ${req.method} ${req.path}`,
    hint:    "Try /api/v2/users or /api/versions",
  });
});

app.use((err, req, res, _next) => {
  console.error("[App Error]", err.message);
  res.status(500).json({ error: "Internal Server Error", message: err.message });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
   console.log(`│  Dashboard  → http://localhost:${PORT}    │`);
  
});
