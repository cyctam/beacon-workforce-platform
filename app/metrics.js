const client = require("prom-client");

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "Duration of HTTP requests in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
});

const httpRequestTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "route", "status"],
});

const totalEmployees = new client.Gauge({
  name: "total_employees",
  help: "Total number of employees in the database",
});

register.registerMetric(httpRequestDuration);
register.registerMetric(httpRequestTotal);
register.registerMetric(totalEmployees);

async function syncEmployeeCount(pool) {
  try {
    const [rows] = await pool.query("SELECT COUNT(*) as count FROM employees");
    totalEmployees.set(rows[0].count);
  } catch {
    // DB not available yet — gauge stays at 0
  }
}

function metricsMiddleware(req, res, next) {
  const end = httpRequestDuration.startTimer();
  const originalSend = res.send.bind(res);

  res.send = function (body) {
    const route = req.route ? req.route.path : req.path;
    const status = res.statusCode.toString();
    const labels = { method: req.method, route, status };

    httpRequestTotal.inc(labels);
    end(labels);

    return originalSend(body);
  };

  next();
}

async function metricsHandler(req, res) {
  res.set("Content-Type", register.contentType);
  res.send(await register.metrics());
}

module.exports = {
  register,
  metricsMiddleware,
  metricsHandler,
  totalEmployees,
  syncEmployeeCount,
};
