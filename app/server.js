const express = require("express");
const { ensureTable, closePool } = require("./models/employee");
const { metricsMiddleware, metricsHandler } = require("./metrics");
const employeesRouter = require("./routes/employees");

const PORT = parseInt(process.env.PORT || "3000", 10);

async function main() {
  await ensureTable();

  const app = express();

  app.use(express.json());
  app.use(metricsMiddleware);

  app.get("/health", (req, res) => {
    res.json({ status: "ok", service: "beacon-api", timestamp: new Date().toISOString() });
  });

  app.get("/readyz", async (req, res) => {
    try {
      const { checkDatabase } = require("./models/employee");
      await checkDatabase();
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "not_ready", dependency: "database" });
    }
  });

  app.get("/metrics", metricsHandler);

  app.use("/employees", employeesRouter);
  app.use("/employee", employeesRouter);

  app.use((req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  app.use((err, req, res, next) => {
    console.error("Unhandled request error:", err);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: "Internal server error" });
  });

  const server = app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}, shutting down...`);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
