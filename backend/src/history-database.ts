import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
const directory = path.resolve(".local");
let database: DatabaseSync | undefined;

export function getDatabase(): DatabaseSync {
    if (database) return database;

    mkdirSync(directory, { recursive: true });
    const db = new DatabaseSync(path.join(directory, "test-history.sqlite"));
    try {
        db.exec(`
            PRAGMA busy_timeout = 5000;
            CREATE TABLE IF NOT EXISTS test_runs (
                id INTEGER PRIMARY KEY,
                run_id TEXT NOT NULL UNIQUE,
                kind TEXT NOT NULL,
                target TEXT NOT NULL,
                requests TEXT NOT NULL,
                started_at TEXT NOT NULL,
                finished_at TEXT NOT NULL,
                load_label TEXT NOT NULL,
                comparison_key TEXT NOT NULL,
                status TEXT NOT NULL,
                metrics TEXT,
                threshold_config TEXT,
                threshold_evaluation TEXT
            );
        `);
        db.exec("BEGIN IMMEDIATE");
        try {
            const columns = db.prepare("PRAGMA table_info(test_runs)").all();
            if (!columns.some(column => column.name === "threshold_config")) {
                db.exec("ALTER TABLE test_runs ADD COLUMN threshold_config TEXT");
            }
            if (!columns.some(column => column.name === "threshold_evaluation")) {
                db.exec("ALTER TABLE test_runs ADD COLUMN threshold_evaluation TEXT");
            }
            if (!columns.some(column => column.name === "load_config")) {
                db.exec("ALTER TABLE test_runs ADD COLUMN load_config TEXT");
            }
            if (!columns.some(column => column.name === "execution_environment")) {
                db.exec("ALTER TABLE test_runs ADD COLUMN execution_environment TEXT");
            }
            if (!columns.some(column => column.name === "execution_logs")) {
                db.exec("ALTER TABLE test_runs ADD COLUMN execution_logs TEXT");
            }
            if (!columns.some(column => column.name === "server_monitoring")) {
                db.exec("ALTER TABLE test_runs ADD COLUMN server_monitoring TEXT");
            }
            if (!columns.some(column => column.name === "project_id")) db.exec("ALTER TABLE test_runs ADD COLUMN project_id TEXT");
            db.exec("COMMIT");
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
        db.exec("CREATE INDEX IF NOT EXISTS idx_runs_regression ON test_runs(comparison_key, status, id)");
        db.exec("CREATE INDEX IF NOT EXISTS idx_runs_dashboard ON test_runs(project_id, finished_at)");
        db.exec("CREATE INDEX IF NOT EXISTS idx_runs_finished ON test_runs(finished_at, id)");
        db.exec("CREATE INDEX IF NOT EXISTS idx_runs_retention_date ON test_runs(julianday(finished_at), id)");
        database = db;
        return db;
    } catch (error) {
        db.close();
        throw error;
    }
}

