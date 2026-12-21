import { randomInt } from "node:crypto";
import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from "mysql2/promise";

export const departments = [
  "College Security",
  "Water Supply",
  "Building & Maintenance",
  "Electrical",
  "IT & Wi-Fi",
  "Housekeeping & Sanitation",
  "Hostel Management",
  "Academics & Administration",
  "Canteen & Mess",
  "Transport",
  "General / Other",
] as const;

export const priorities = ["Low", "Medium", "High", "Urgent"] as const;
export const complaintStatuses = ["Pending", "In Progress", "Resolved", "Rejected"] as const;

export type Department = (typeof departments)[number];
export type Priority = (typeof priorities)[number];
export type ComplaintStatus = (typeof complaintStatuses)[number];

export interface Complaint {
  id: number;
  ticket_id: string;
  student_name: string;
  location: string;
  original_message: string;
  summary: string;
  department: Department;
  priority: Priority;
  status: ComplaintStatus;
  created_at: string | Date;
  updated_at: string | Date;
  student_prn?: string | null;
}

export interface NewComplaint {
  studentName: string;
  studentPrn?: string;
  location: string;
  originalMessage: string;
  summary: string;
  department: Department;
  priority: Priority;
}

export interface ComplaintFilters {
  department?: string;
  status?: ComplaintStatus;
  priority?: Priority;
  search?: string;
}

export interface ComplaintRepository {
  createComplaint(input: NewComplaint): Promise<Complaint>;
  listComplaints(filters: ComplaintFilters): Promise<Complaint[]>;
  getStats(): Promise<{
    total: number;
    pending: number;
    in_progress: number;
    resolved: number;
    departments: Array<{ department: string; count: number }>;
  }>;
  updateComplaint(
    id: number,
    updates: { status?: ComplaintStatus; department?: Department },
  ): Promise<Complaint | null>;
  deleteComplaint(id: number): Promise<boolean>;
}

let pool: Pool | undefined;

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: Number(process.env.DB_PORT || 3306),
      connectTimeout: 15000,
      ssl: { rejectUnauthorized: false },
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });
  }
  return pool;
}

export async function initializeDatabase(): Promise<void> {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const databaseName = process.env.DB_NAME;
  if (!host || !user || !databaseName) {
    const missing = [
      !host && "DB_HOST",
      !user && "DB_USER",
      !databaseName && "DB_NAME",
    ].filter((key): key is string => Boolean(key));
    throw new Error(`Missing database configuration: ${missing.join(", ")}`);
  }

  const port = Number(process.env.DB_PORT || 3306);
  console.info(`Connecting to MySQL at ${host}:${port}`);

  const bootstrapConnection = await mysql.createConnection({
    host,
    port,
    user,
    password: process.env.DB_PASSWORD,
    connectTimeout: 15000,
    ssl: { rejectUnauthorized: false },
  });
  try {
    const escapedDatabaseName = databaseName.replace(/`/g, "``");
    await bootstrapConnection.query(`CREATE DATABASE IF NOT EXISTS \`${escapedDatabaseName}\``);
  } finally {
    await bootstrapConnection.end();
  }

  await getPool().execute(`
    CREATE TABLE IF NOT EXISTS complaints (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ticket_id VARCHAR(20) UNIQUE NOT NULL,
      student_name VARCHAR(100) DEFAULT 'Anonymous',
      location VARCHAR(150) DEFAULT 'Not Specified',
      original_message TEXT NOT NULL,
      summary VARCHAR(255) NOT NULL,
      department VARCHAR(50) NOT NULL,
      priority ENUM('Low', 'Medium', 'High', 'Urgent') DEFAULT 'Medium',
      status ENUM('Pending', 'In Progress', 'Resolved', 'Rejected') DEFAULT 'Pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await getPool().execute(`
    CREATE TABLE IF NOT EXISTS students (
      id INT AUTO_INCREMENT PRIMARY KEY,
      prn VARCHAR(40) NOT NULL UNIQUE,
      full_name VARCHAR(120) NOT NULL,
      department VARCHAR(100) NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const [columns] = await getPool().execute<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'complaints' AND COLUMN_NAME = 'student_prn'`,
    [databaseName],
  );
  if (columns.length === 0) {
    await getPool().execute(
      "ALTER TABLE complaints ADD COLUMN student_prn VARCHAR(40) NULL",
    );
  }
}

async function findComplaint(id: number): Promise<Complaint | null> {
  const [rows] = await getPool().execute<(Complaint & RowDataPacket)[]>(
    "SELECT * FROM complaints WHERE id = ?",
    [id],
  );
  return rows[0] ?? null;
}

export const complaintRepository: ComplaintRepository = {
  async createComplaint(input) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const ticketId = `CMP-${randomInt(100000, 1000000)}`;
      try {
        const [result] = await getPool().execute<ResultSetHeader>(
          `INSERT INTO complaints
            (ticket_id, student_name, location, original_message, summary, department, priority, student_prn)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ticketId,
            input.studentName,
            input.location,
            input.originalMessage,
            input.summary,
            input.department,
            input.priority,
            input.studentPrn ?? null,
          ],
        );
        const complaint = await findComplaint(result.insertId);
        if (!complaint) throw new Error("The new complaint could not be retrieved.");
        return complaint;
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "ER_DUP_ENTRY" &&
          attempt < 4
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new Error("Could not generate a unique complaint ticket.");
  },

  async listComplaints(filters) {
    const conditions: string[] = [];
    const values: Array<string> = [];
    if (filters.department) {
      conditions.push("department = ?");
      values.push(filters.department);
    }
    if (filters.status) {
      conditions.push("status = ?");
      values.push(filters.status);
    }
    if (filters.priority) {
      conditions.push("priority = ?");
      values.push(filters.priority);
    }
    if (filters.search) {
      conditions.push("(ticket_id LIKE ? OR summary LIKE ? OR location LIKE ?)");
      const searchTerm = `%${filters.search}%`;
      values.push(searchTerm, searchTerm, searchTerm);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const [rows] = await getPool().execute<(Complaint & RowDataPacket)[]>(
      `SELECT * FROM complaints ${where} ORDER BY created_at DESC`,
      values,
    );
    return rows;
  },

  async getStats() {
    const [countRows] = await getPool().query<RowDataPacket[]>(`
      SELECT
        COUNT(*) AS total,
        SUM(status = 'Pending') AS pending,
        SUM(status = 'In Progress') AS in_progress,
        SUM(status = 'Resolved') AS resolved
      FROM complaints
    `);
    const [departmentRows] = await getPool().query<RowDataPacket[]>(`
      SELECT department, COUNT(*) AS count
      FROM complaints
      GROUP BY department
      ORDER BY department
    `);
    const counts = countRows[0] as {
      total: number | string;
      pending: number | string | null;
      in_progress: number | string | null;
      resolved: number | string | null;
    };
    return {
      total: Number(counts.total),
      pending: Number(counts.pending ?? 0),
      in_progress: Number(counts.in_progress ?? 0),
      resolved: Number(counts.resolved ?? 0),
      departments: departmentRows.map((row) => ({
        department: String(row.department),
        count: Number(row.count),
      })),
    };
  },

  async updateComplaint(id, updates) {
    const fields: string[] = [];
    const values: Array<string | number> = [];
    if (updates.status) {
      fields.push("status = ?");
      values.push(updates.status);
    }
    if (updates.department) {
      fields.push("department = ?");
      values.push(updates.department);
    }
    if (fields.length) {
      await getPool().execute(
        `UPDATE complaints SET ${fields.join(", ")} WHERE id = ?`,
        [...values, id],
      );
    }
    return findComplaint(id);
  },

  async deleteComplaint(id) {
    const [result] = await getPool().execute<ResultSetHeader>(
      "DELETE FROM complaints WHERE id = ?",
      [id],
    );
    return result.affectedRows > 0;
  },
};
