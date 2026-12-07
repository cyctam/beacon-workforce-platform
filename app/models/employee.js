const mysql = require("mysql2/promise");
const { syncEmployeeCount } = require("../metrics");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "3306", 10),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "employee_directory",
  waitForConnections: true,
  connectionLimit: 10,
  maxIdle: 10,
  idleTimeout: 60000,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
});

const EMPLOYEE_FIELDS = [
  "id",
  "first_name",
  "last_name",
  "email",
  "position",
  "department",
  "salary",
  "hire_date",
  "created_at",
  "updated_at",
];

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  position VARCHAR(100) DEFAULT NULL,
  department VARCHAR(100) DEFAULT NULL,
  salary DECIMAL(10,2) DEFAULT NULL,
  hire_date DATE DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

async function checkDatabase() {
  await pool.query("SELECT 1");
}

async function ensureTable() {
  const conn = await pool.getConnection();
  try {
    await conn.query(SCHEMA_SQL);
  } finally {
    conn.release();
  }
}

function formatEmployee(row) {
  if (!row) return null;
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    position: row.position,
    department: row.department,
    salary: row.salary ? parseFloat(row.salary) : null,
    hireDate: row.hire_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function findAll() {
  const [rows] = await pool.query("SELECT ?? FROM employees ORDER BY id ASC", [
    EMPLOYEE_FIELDS,
  ]);
  return rows.map(formatEmployee);
}

async function findById(id) {
  const [rows] = await pool.query("SELECT ?? FROM employees WHERE id = ?", [
    EMPLOYEE_FIELDS,
    id,
  ]);
  return rows.length ? formatEmployee(rows[0]) : null;
}

async function create(employee) {
  const [result] = await pool.query(
    `INSERT INTO employees (first_name, last_name, email, position, department, salary, hire_date)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      employee.firstName,
      employee.lastName,
      employee.email,
      employee.position || null,
      employee.department || null,
      employee.salary || null,
      employee.hireDate || null,
    ],
  );
  await syncEmployeeCount(pool);
  return findById(result.insertId);
}

async function update(id, employee) {
  const fields = [];
  const values = [];

  if (employee.firstName !== undefined) {
    fields.push("first_name = ?");
    values.push(employee.firstName);
  }
  if (employee.lastName !== undefined) {
    fields.push("last_name = ?");
    values.push(employee.lastName);
  }
  if (employee.email !== undefined) {
    fields.push("email = ?");
    values.push(employee.email);
  }
  if (employee.position !== undefined) {
    fields.push("position = ?");
    values.push(employee.position);
  }
  if (employee.department !== undefined) {
    fields.push("department = ?");
    values.push(employee.department);
  }
  if (employee.salary !== undefined) {
    fields.push("salary = ?");
    values.push(employee.salary);
  }
  if (employee.hireDate !== undefined) {
    fields.push("hire_date = ?");
    values.push(employee.hireDate);
  }

  if (fields.length === 0) return findById(id);

  values.push(id);
  await pool.query(
    `UPDATE employees SET ${fields.join(", ")} WHERE id = ?`,
    values,
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query("DELETE FROM employees WHERE id = ?", [id]);
  const deleted = result.affectedRows > 0;
  if (deleted) await syncEmployeeCount(pool);
  return deleted;
}

async function closePool() {
  await pool.end();
}

module.exports = {
  ensureTable,
  findAll,
  findById,
  create,
  update,
  remove,
  closePool,
};
