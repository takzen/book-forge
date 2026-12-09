import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

let database: ReturnType<typeof drizzle<typeof schema>> | undefined;

/**
 * Location of the SQLite file. `BOOK_FORGE_DB` lets the test suite point at a
 * throwaway database — it previously ran against the live library, creating and
 * deleting real books (and leaving orphans behind whenever a test failed).
 */
export function getDatabaseFile() {
  const override = process.env.BOOK_FORGE_DB;
  if (override) {
    return isAbsolute(override) ? override : join(process.cwd(), override);
  }
  return join(process.cwd(), "data", "book-forge.db");
}

function createDatabase() {
  const databaseFile = getDatabaseFile();
  mkdirSync(dirname(databaseFile), { recursive: true });

  const sqlite = new Database(databaseFile);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      format TEXT NOT NULL DEFAULT 'a5',
      status TEXT NOT NULL DEFAULT 'draft',
      cover_image TEXT NOT NULL DEFAULT '',
      cover_design TEXT NOT NULL DEFAULT '',
      back_cover_image TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY NOT NULL,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      parent_id TEXT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'chapter',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS book_settings (
      book_id TEXT PRIMARY KEY NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      font_family TEXT NOT NULL DEFAULT 'serif',
      font_size_pt INTEGER NOT NULL DEFAULT 11,
      line_height INTEGER NOT NULL DEFAULT 160,
      margin_top_mm INTEGER NOT NULL DEFAULT 20,
      margin_bottom_mm INTEGER NOT NULL DEFAULT 20,
      margin_side_mm INTEGER NOT NULL DEFAULT 18,
      chapter_start TEXT NOT NULL DEFAULT 'any',
      updated_at INTEGER NOT NULL
    );
  `);

  // Safe runtime migration for existing databases
  try {
    sqlite.exec("ALTER TABLE books ADD COLUMN cover_image TEXT NOT NULL DEFAULT '';");
  } catch {
    // Column already exists
  }
  try {
    sqlite.exec("ALTER TABLE books ADD COLUMN cover_design TEXT NOT NULL DEFAULT '';");
  } catch {
    // Column already exists
  }
  try {
    sqlite.exec("ALTER TABLE books ADD COLUMN back_cover_image TEXT NOT NULL DEFAULT '';");
  } catch {
    // Column already exists
  }
  try {
    sqlite.exec("ALTER TABLE chapters ADD COLUMN subtitle TEXT NOT NULL DEFAULT '';");
  } catch {
    // Column already exists
  }

  return drizzle(sqlite, { schema });
}

export function getDb() {
  database ??= createDatabase();
  return database;
}
