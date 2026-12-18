import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.ai_service import generate_repair_with_ai
from app.db import create_repair
from app.schemas import RepairCreate


class FakeSupabaseQuery:
    def __init__(self, table_name: str) -> None:
        self.table_name = table_name
        self.payload: dict[str, object] = {}

    def select(self, _: str):
        return self

    def eq(self, *_: object):
        return self

    def limit(self, _: int):
        return self

    def insert(self, payload: dict[str, object]):
        self.payload = payload
        return self

    def update(self, _: dict[str, object]):
        return self

    def execute(self):
        if self.table_name == "scan_source_files":
            data = [
                {
                    "source_path": "src/view.js",
                    "source_content": "element.innerHTML = input;",
                }
            ]
        elif self.table_name == "repairs":
            data = [
                {
                    **self.payload,
                    "id": "repair-id",
                    "created_at": "2026-12-18T00:00:00+00:00",
                }
            ]
        elif self.table_name == "repair_history":
            data = [
                {
                    **self.payload,
                    "id": "history-id",
                    "created_at": "2026-12-18T00:00:00+00:00",
                }
            ]
        else:
            data = []
        return SimpleNamespace(data=data)


class FakeSupabaseClient:
    def table(self, table_name: str) -> FakeSupabaseQuery:
        return FakeSupabaseQuery(table_name)


class AIRepairSourceGuardTests(unittest.TestCase):
    @patch("app.ai_service._call_nvidia_nim")
    def test_does_not_generate_a_patch_without_original_source(self, call_model) -> None:
        result = generate_repair_with_ai(
            title="Unsafe HTML injection",
            category="security",
            severity="high",
            description="Review HTML injection sinks.",
            affected_url="https://example.test/assets/index.js",
        )

        call_model.assert_not_called()
        self.assertEqual(result["files_changed"], [])
        self.assertEqual(result["patch_diff"], "")
        self.assertEqual(result["updated_file_content"], "")
        self.assertIn("No original source file", result["explanation"])

    @patch("app.ai_service._call_nvidia_nim")
    def test_only_reports_the_provided_source_file_as_changed(self, call_model) -> None:
        call_model.return_value = (
            {
                "explanation": "Use a safe output encoding.",
                "files_changed": ["src/view.js", "assets/bundle.js"],
                "patch_diff": "--- a/src/view.js\n+++ b/src/view.js\n",
                "updated_file_content": "element.textContent = input;",
            },
            "test-model",
        )

        result = generate_repair_with_ai(
            title="Unsafe HTML injection",
            category="security",
            severity="high",
            description="Review HTML injection sinks.",
            affected_url="https://example.test/src/view.js",
            target_file_path="src/view.js",
            file_content="element.innerHTML = input;",
        )

        self.assertEqual(result["files_changed"], ["src/view.js"])
        self.assertEqual(result["patch_diff"], "--- a/src/view.js\n+++ b/src/view.js\n")
        self.assertIn(
            "element.innerHTML = input;",
            call_model.call_args.args[1],
        )

    @patch("app.ai_service._call_nvidia_nim")
    def test_redacts_credentials_before_sending_source_to_ai(self, call_model) -> None:
        call_model.return_value = (
            {
                "explanation": "Use a safe output encoding.",
                "files_changed": ["src/view.js"],
                "patch_diff": "--- a/src/view.js\n+++ b/src/view.js\n",
                "updated_file_content": "element.textContent = input;",
            },
            "test-model",
        )
        secret = "ghp_abcdefghijklmnopqrstuvwxyz123456"

        generate_repair_with_ai(
            title="Unsafe HTML injection",
            category="security",
            severity="high",
            description="Review HTML injection sinks.",
            affected_url="https://example.test/src/view.js",
            target_file_path="src/view.js",
            file_content=f"const token = '{secret}';\nelement.innerHTML = input;",
        )

        model_prompt = call_model.call_args.args[1]
        self.assertNotIn(secret, model_prompt)
        self.assertIn("[REDACTED]", model_prompt)

    @patch("app.db.generate_repair_with_ai")
    @patch("app.db._load_latest_investigations", return_value={})
    @patch("app.db._get_owned_finding_row")
    @patch("app.db.require_supabase_client", return_value=FakeSupabaseClient())
    def test_create_repair_loads_source_context_for_the_finding(
        self,
        _client,
        get_finding,
        _investigations,
        generate_repair,
    ) -> None:
        get_finding.return_value = {
            "id": "finding-id",
            "scan_id": "scan-id",
            "affected_url": "https://source.local/src/view.js",
            "title": "Unsafe HTML injection",
            "category": "security",
            "severity": "high",
            "description": "Review HTML injection sinks.",
            "status": "open",
        }
        generate_repair.return_value = {
            "explanation": "Use a safe output encoding.",
            "files_changed": ["src/view.js"],
            "patch_diff": "--- a/src/view.js\n+++ b/src/view.js\n",
            "updated_file_content": "",
        }

        repair = create_repair(
            "user-id",
            RepairCreate(finding_id="finding-id", repair_mode="prompt"),
        )

        self.assertEqual(
            generate_repair.call_args.kwargs["file_content"],
            "element.innerHTML = input;",
        )
        self.assertEqual(
            generate_repair.call_args.kwargs["target_file_path"],
            "src/view.js",
        )
        self.assertTrue(repair.source_context_available)


if __name__ == "__main__":
    unittest.main()
