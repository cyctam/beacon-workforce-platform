const { describe, it, before, after, beforeEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

let server;
let baseUrl;
let fakeEmployees;

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method,
        headers: body ? { "content-type": "application/json" } : {},
        timeout: 5000,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode,
              body: data ? JSON.parse(data) : null,
            });
          } catch {
            resolve({ status: res.statusCode, body: data });
          }
        });
      },
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy(new Error("Request timeout"));
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function createMockPool() {
  fakeEmployees = [];

  return {
    getConnection: async () => ({
      query: async () => [],
      release: () => {},
    }),
    query: async (sql, params) => {
      if (sql.includes("COUNT(*)")) {
        return [[{ count: fakeEmployees.length }], []];
      }

      if (sql.includes("SELECT") && !sql.includes("WHERE")) {
        const result = fakeEmployees.map((e, i) => ({ id: i + 1, ...e }));
        return [result, []];
      }

      if (sql.includes("SELECT") && sql.includes("WHERE id = ?")) {
        const id = params[params.length - 1];
        const idx = id - 1;
        if (idx < 0 || idx >= fakeEmployees.length) return [[], []];
        return [[{ id, ...fakeEmployees[idx] }], []];
      }

      if (sql.includes("INSERT")) {
        const email = params[2];
        if (fakeEmployees.some((e) => e.email === email)) {
          const err = new Error("Duplicate entry");
          err.code = "ER_DUP_ENTRY";
          throw err;
        }
        fakeEmployees.push({
          first_name: params[0],
          last_name: params[1],
          email: params[2],
          position: params[3],
          department: params[4],
          salary: params[5],
          hire_date: params[6],
        });
        return [{ insertId: fakeEmployees.length }, []];
      }

      if (sql.includes("UPDATE")) {
        const id = params[params.length - 1];
        const idx = id - 1;
        if (idx < 0 || idx >= fakeEmployees.length)
          return [{ affectedRows: 0 }, []];

        const setClause = sql.match(/SET (.+?) WHERE/);
        if (setClause) {
          const parts = setClause[1].split(",");
          for (let i = 0; i < parts.length; i++) {
            const trimmed = parts[i].trim();
            if (trimmed.startsWith("email = ?")) {
              if (
                fakeEmployees.some((e, j) => j !== idx && e.email === params[i])
              ) {
                const err = new Error("Duplicate entry");
                err.code = "ER_DUP_ENTRY";
                throw err;
              }
            }
          }
          const dbToProp = {
            first_name: "first_name",
            last_name: "last_name",
            email: "email",
            position: "position",
            department: "department",
            salary: "salary",
            hire_date: "hire_date",
          };
          const setFields = setClause[1]
            .split(",")
            .map((s) => s.trim().match(/^(\w+)/)[1]);
          for (let i = 0; i < setFields.length; i++) {
            const prop = dbToProp[setFields[i]];
            if (prop) fakeEmployees[idx][prop] = params[i];
          }
        }
        return [{ affectedRows: 1 }, []];
      }

      if (sql.includes("DELETE")) {
        const id = params[0];
        const idx = id - 1;
        if (idx < 0 || idx >= fakeEmployees.length)
          return [{ affectedRows: 0 }, []];
        fakeEmployees.splice(idx, 1);
        return [{ affectedRows: 1 }, []];
      }

      return [[], []];
    },
    end: async () => {},
  };
}

// Mock mysql2/promise.createPool BEFORE any other module loads it
const mysql2 = require("mysql2/promise");
mock.method(mysql2, "createPool", () => createMockPool());

describe("Employee Directory API", () => {
  before(async () => {
    // Clear only app-level caches so they pick up the already-mocked mysql2
    delete require.cache[require.resolve("../models/employee")];
    delete require.cache[require.resolve("../routes/employees")];
    delete require.cache[require.resolve("../metrics")];

    const express = require("express");
    const { ensureTable } = require("../models/employee");
    const { metricsMiddleware, metricsHandler } = require("../metrics");
    const employeesRouter = require("../routes/employees");

    await ensureTable();

    const app = express();
    app.use(express.json());
    app.use(metricsMiddleware);
    app.get("/health", (req, res) =>
      res.json({ status: "ok", timestamp: "2026-01-01T00:00:00.000Z" }),
    );
    app.get("/metrics", metricsHandler);
    app.use("/employees", employeesRouter);
    app.use("/employee", employeesRouter);

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    mock.reset();
  });

  describe("GET /employees", () => {
    it("returns empty array when no employees", async () => {
      fakeEmployees.length = 0;
      const res = await request("GET", "/employees");
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, { data: [] });
    });

    it("returns all employees", async () => {
      fakeEmployees.length = 0;
      fakeEmployees.push(
        { first_name: "Yuki", last_name: "Tanaka", email: "yuki@example.com" },
        { first_name: "Kenji", last_name: "Sato", email: "kenji@example.com" },
      );
      const res = await request("GET", "/employees");
      assert.equal(res.status, 200);
      assert.equal(res.body.data.length, 2);
      assert.equal(res.body.data[0].firstName, "Yuki");
    });
  });

  describe("POST /employee", () => {
    beforeEach(() => {
      fakeEmployees.length = 0;
    });

    it("creates employee with required fields", async () => {
      const res = await request("POST", "/employee", {
        firstName: "Yuki",
        lastName: "Tanaka",
        email: "yuki@example.com",
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.firstName, "Yuki");
      assert.equal(res.body.data.lastName, "Tanaka");
      assert.equal(res.body.data.email, "yuki@example.com");
    });

    it("returns 400 when firstName missing", async () => {
      const res = await request("POST", "/employee", {
        lastName: "Tanaka",
        email: "yuki@example.com",
      });
      assert.equal(res.status, 400);
      assert.ok(res.body.error.includes("Missing"));
    });

    it("returns 400 when lastName missing", async () => {
      const res = await request("POST", "/employee", {
        firstName: "Yuki",
        email: "yuki@example.com",
      });
      assert.equal(res.status, 400);
    });

    it("returns 400 when email missing", async () => {
      const res = await request("POST", "/employee", {
        firstName: "Yuki",
        lastName: "Tanaka",
      });
      assert.equal(res.status, 400);
    });

    it("returns 409 on duplicate email", async () => {
      await request("POST", "/employee", {
        firstName: "Yuki",
        lastName: "Tanaka",
        email: "yuki@example.com",
      });
      const res = await request("POST", "/employee", {
        firstName: "Yuki",
        lastName: "Tanaka",
        email: "yuki@example.com",
      });
      assert.equal(res.status, 409);
    });

    it("creates employee with all optional fields", async () => {
      const res = await request("POST", "/employee", {
        firstName: "Yuki",
        lastName: "Tanaka",
        email: "yuki@example.com",
        position: "Pastry Chef",
        department: "Kitchen",
        salary: 450000,
        hireDate: "2024-04-01",
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.position, "Pastry Chef");
      assert.equal(res.body.data.salary, 450000);
    });
  });

  describe("PUT /employee/:id", () => {
    beforeEach(() => {
      fakeEmployees.length = 0;
      fakeEmployees.push({
        first_name: "Yuki",
        last_name: "Tanaka",
        email: "yuki@example.com",
      });
    });

    it("updates employee partially", async () => {
      const res = await request("PUT", "/employee/1", {
        position: "Head Chef",
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.position, "Head Chef");
      assert.equal(res.body.data.firstName, "Yuki");
    });

    it("updates employee fully", async () => {
      const res = await request("PUT", "/employee/1", {
        firstName: "Yuki",
        lastName: "Tanaka",
        email: "yuki@new.example.com",
        position: "Head Chef",
        department: "Kitchen",
        salary: 600000,
        hireDate: "2025-01-01",
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.email, "yuki@new.example.com");
    });

    it("returns 404 for non-existent employee", async () => {
      const res = await request("PUT", "/employee/999", { position: "Chef" });
      assert.equal(res.status, 404);
    });

    it("returns 400 for empty body", async () => {
      const res = await request("PUT", "/employee/1", {});
      assert.equal(res.status, 400);
    });
  });

  describe("DELETE /employee/:id", () => {
    beforeEach(() => {
      fakeEmployees.length = 0;
      fakeEmployees.push({
        first_name: "Yuki",
        last_name: "Tanaka",
        email: "yuki@example.com",
      });
    });

    it("deletes existing employee", async () => {
      const res = await request("DELETE", "/employee/1");
      assert.equal(res.status, 200);
      assert.equal(res.body.message, "Employee deleted successfully");
      assert.equal(fakeEmployees.length, 0);
    });

    it("returns 404 for non-existent employee", async () => {
      const res = await request("DELETE", "/employee/999");
      assert.equal(res.status, 404);
    });
  });

  describe("GET /health", () => {
    it("returns ok", async () => {
      const res = await request("GET", "/health");
      assert.equal(res.status, 200);
      assert.equal(res.body.status, "ok");
    });
  });

  describe("GET /metrics", () => {
    it("returns prometheus metrics", async () => {
      const res = await request("GET", "/metrics");
      assert.equal(res.status, 200);
    });
  });
});
