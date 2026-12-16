import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "bughunter.db"


def get_db_path() -> Path:
    env_path = os.getenv("BUGHUNTER_DB_PATH")
    return Path(env_path) if env_path else DEFAULT_DB_PATH


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS scans (
                id TEXT PRIMARY KEY,
                website_url TEXT NOT NULL,
                website_domain TEXT NOT NULL,
                started_at TEXT NOT NULL,
                completed_at TEXT,
                pages_tested INTEGER NOT NULL DEFAULT 0,
                pages_discovered INTEGER NOT NULL DEFAULT 0,
                pages_skipped INTEGER NOT NULL DEFAULT 0,
                page_limit INTEGER NOT NULL DEFAULT 10,
                crawl_depth INTEGER NOT NULL DEFAULT 2,
                viewports_json TEXT NOT NULL,
                issues_found INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL,
                repo_full_name TEXT,
                branch TEXT,
                modules_json TEXT NOT NULL,
                error_message TEXT
            );

            CREATE TABLE IF NOT EXISTS findings (
                id TEXT PRIMARY KEY,
                scan_id TEXT NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL,
                page_url TEXT NOT NULL,
                confidence INTEGER NOT NULL,
                status TEXT NOT NULL,
                detected_at TEXT NOT NULL,
                description TEXT NOT NULL,
                evidence_json TEXT NOT NULL,
                hypothesis_json TEXT NOT NULL,
                FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS repairs (
                id TEXT PRIMARY KEY,
                finding_id TEXT NOT NULL,
                finding_title TEXT NOT NULL,
                mode TEXT NOT NULL,
                repository TEXT,
                original_branch TEXT,
                repair_branch TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                status TEXT NOT NULL,
                verification_result TEXT NOT NULL,
                pr_url TEXT,
                file_path TEXT,
                diff_lines_json TEXT,
                prompt_text TEXT,
                timeline_json TEXT NOT NULL,
                FOREIGN KEY (finding_id) REFERENCES findings(id) ON DELETE CASCADE
            );
            """
        )
