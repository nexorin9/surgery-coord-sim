import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import path from 'path';
import fs from 'fs';
import { initializeSchema } from './schema';

const DB_PATH = path.join(__dirname, '..', '..', 'data', 'surgery_sim.db');

let dbInstance: SqlJsDatabase | null = null;
let dbReady: Promise<SqlJsDatabase> | null = null;

export async function initDatabase(): Promise<SqlJsDatabase> {
  if (dbInstance) return dbInstance;

  if (!dbReady) {
    dbReady = (async () => {
      const SQL = await initSqlJs();

      let db: SqlJsDatabase;

      if (fs.existsSync(DB_PATH)) {
        const fileBuffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(fileBuffer);
      } else {
        db = new SQL.Database();
      }

      initializeSchema(db as any);
      dbInstance = db;
      return db;
    })();
  }

  return dbReady;
}

export function getDatabase(): SqlJsDatabase {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    saveDatabase();
    dbInstance.close();
    dbInstance = null;
    dbReady = null;
  }
}

export function saveDatabase(): void {
  if (dbInstance) {
    const data = dbInstance.export();
    const buffer = Buffer.from(data);
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DB_PATH, buffer);
  }
}

export function resetDatabase(): void {
  const db = getDatabase();
  db.run(`DELETE FROM turnaround_records`);
  db.run(`DELETE FROM simulation_runs`);
  db.run(`DELETE FROM season_rankings`);
  db.run(`DELETE FROM response_time_stats`);
  db.run(`DELETE FROM surgery_records`);
  db.run(`DELETE FROM departments`);
}