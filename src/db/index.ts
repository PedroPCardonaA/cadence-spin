import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

let db: SQLiteDatabase | null = null;

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    segments_json TEXT NOT NULL,
    is_preset INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    planned_sec INTEGER NOT NULL,
    active_sec INTEGER NOT NULL,
    completed INTEGER NOT NULL,
    segments_done INTEGER NOT NULL,
    segments_total INTEGER NOT NULL,
    standing_sec INTEGER NOT NULL,
    avg_resistance REAL NOT NULL,
    avg_rpm REAL NOT NULL,
    effort INTEGER,
    cue_mode TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_started_at ON sessions (started_at);
  `,
];

/** Opens cadence.db and runs pending migrations (tracked with PRAGMA user_version). */
export function getDb(): SQLiteDatabase {
  if (db) return db;
  db = openDatabaseSync('cadence.db');
  db.execSync('PRAGMA journal_mode = WAL;');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    const next = version + 1;
    db.withTransactionSync(() => {
      db!.execSync(sql);
      db!.execSync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  return db;
}
