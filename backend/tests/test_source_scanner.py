import io
import unittest
import zipfile

from app.source_scanner import (
    _analyze_source,
    parse_github_repository,
    redact_source_secrets,
    validate_source_archive,
)
from app.scanner import PageAnalyzer


def create_archive(path: str, content: str) -> bytes:
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr(path, content)
    return output.getvalue()


class SourceArchiveTests(unittest.TestCase):
    def test_accepts_supported_source_files(self) -> None:
        archive = create_archive("project/index.html", "<html></html>")

        self.assertEqual(validate_source_archive(archive), 1)

    def test_rejects_non_zip_upload(self) -> None:
        with self.assertRaisesRegex(ValueError, "valid ZIP"):
            validate_source_archive(b"not a zip file")

    def test_rejects_path_traversal(self) -> None:
        archive = create_archive("../outside.js", "const value = 1;")

        with self.assertRaisesRegex(ValueError, "unsafe file path"):
            validate_source_archive(archive)

    def test_rejects_archives_without_supported_source_files(self) -> None:
        archive = create_archive("project/image.png", "not really an image")

        with self.assertRaisesRegex(ValueError, "no supported source"):
            validate_source_archive(archive)

    def test_accepts_only_github_repository_urls(self) -> None:
        self.assertEqual(
            parse_github_repository("https://github.com/owner/project.git"),
            ("owner", "project"),
        )
        with self.assertRaisesRegex(ValueError, "GitHub repository"):
            parse_github_repository("https://example.com/owner/project")

    def test_collects_only_same_origin_javascript_and_stylesheet_assets(self) -> None:
        analyzer = PageAnalyzer("https://example.com/")
        analyzer.feed(
            '<script src="/app.js"></script>'
            '<link rel="stylesheet" href="/styles.css">'
            '<script src="https://cdn.example.net/library.js"></script>'
        )

        self.assertEqual(
            analyzer.source_assets,
            {"https://example.com/app.js", "https://example.com/styles.css"},
        )

    def test_detects_mixed_content_loaded_by_https_pages(self) -> None:
        analyzer = PageAnalyzer("https://example.com/")
        analyzer.feed(
            '<script src="http://cdn.example.net/app.js"></script>'
            '<img src="http://cdn.example.net/image.png">'
            '<script src="/secure.js"></script>'
        )

        self.assertEqual(
            analyzer.insecure_resources,
            {
                "http://cdn.example.net/app.js",
                "http://cdn.example.net/image.png",
            },
        )

    def test_detects_additional_source_security_patterns(self) -> None:
        _, findings = _analyze_source(
            source_path="src/server.py",
            content=(
                "requests.get(url, verify=False)\n"
                "subprocess.run(command, shell=True)\n"
                "yaml.load(untrusted)\n"
                "allow_origins = ['*']\n"
            ),
            page_url="https://source.local/src/server.py",
            testing_modules={"security": True},
            viewports=["desktop"],
        )

        titles = {str(finding["title"]) for finding in findings}
        self.assertIn("TLS certificate verification disabled", titles)
        self.assertIn("Potential unsafe shell command execution", titles)
        self.assertIn("Potential unsafe deserialization", titles)
        self.assertIn("Permissive cross-origin resource sharing", titles)

    def test_source_security_checks_can_be_disabled(self) -> None:
        _, findings = _analyze_source(
            source_path="src/server.py",
            content="requests.get(url, verify=False)",
            page_url="https://source.local/src/server.py",
            testing_modules={"security": False},
            viewports=["desktop"],
        )

        self.assertEqual(findings, [])

    def test_redacts_credentials_and_private_key_bodies_from_source(self) -> None:
        secret = "ghp_abcdefghijklmnopqrstuvwxyz123456"
        private_key = (
            "-----BEGIN PRIVATE KEY-----\nprivate-key-material\n"
            "-----END PRIVATE KEY-----"
        )

        redacted = redact_source_secrets(
            f"token = '{secret}'\n{private_key}"
        )

        self.assertNotIn(secret, redacted)
        self.assertNotIn("private-key-material", redacted)
        self.assertIn("[REDACTED PRIVATE KEY]", redacted)

    def test_reports_html_accessibility_and_source_security_without_exposing_secret(self) -> None:
        secret = "ghp_abcdefghijklmnopqrstuvwxyz123456"
        _, findings = _analyze_source(
            source_path="src/index.html",
            content=(
                f"<html><img src='logo.png'><a>link</a><input>"
                "<script src='http://cdn.example.net/app.js'></script>"
                f"<script>eval('x');</script>{secret}</html>"
            ),
            page_url="https://source.local/src/index.html",
            testing_modules={
                "accessibility": True,
                "visual": True,
                "security": True,
            },
            viewports=["mobile"],
        )

        titles = {str(finding["title"]) for finding in findings}
        descriptions = " ".join(str(finding["description"]) for finding in findings)
        self.assertIn("Missing or empty <title> element", titles)
        self.assertIn("Missing lang attribute on <html>", titles)
        self.assertIn("Possible hard-coded GitHub access token", titles)
        self.assertIn("Dynamic code evaluation", titles)
        self.assertIn("Mixed-content resource on HTTPS page", titles)
        self.assertIn("Anchor element missing href", titles)
        self.assertIn("1 form control(s) missing labels", titles)
        self.assertNotIn(secret, descriptions)


if __name__ == "__main__":
    unittest.main()
