from __future__ import annotations

import sys
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

TESTS_DIR = Path(__file__).resolve().parent
BACKEND_DIR = TESTS_DIR.parent
for p in (str(TESTS_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from conftest import FakeHTTPResponse
from app.core.config import Settings
from app.tools.web_search import WebSearchError, search_web


class TestWebSearch(unittest.TestCase):
    def test_web_search_returns_structured_results(self) -> None:
        cfg = Settings(tavily_api_key="tvly-test-key", groq_api_key="gsk-test-key")
        fake_payload = {
            "answer": "India's population is approximately 1.45 billion.",
            "results": [
                {
                    "title": "Worldometer India Population",
                    "url": "https://www.worldometers.info/world-population/india-population/",
                    "content": "The current population of India is 1,450,935,791.",
                },
                {
                    "title": "Unsafe Link",
                    "url": "javascript:alert(1)",
                    "content": "Should be ignored",
                },
            ],
        }
        with patch.dict(sys.modules, {"tavily": None}):
            with patch("urllib.request.urlopen", return_value=FakeHTTPResponse(fake_payload)):
                res = search_web("India population", settings=cfg)

        self.assertIn("1.45 billion", res["summary"])
        self.assertEqual(len(res["results"]), 1)
        self.assertEqual(res["results"][0]["source_title"], "Worldometer India Population")
        self.assertEqual(res["results"][0]["website_name"], "worldometers.info")
        self.assertTrue(res["results"][0]["source_url"].startswith("https://"))

    def test_web_search_handles_empty_results(self) -> None:
        cfg = Settings(tavily_api_key="tvly-test-key")
        with patch.dict(sys.modules, {"tavily": None}):
            with patch("urllib.request.urlopen", return_value=FakeHTTPResponse({"results": []})):
                res = search_web("obscure nonexistent topic xyz", settings=cfg)
        self.assertEqual(res["results"], [])
        self.assertIn("No web search results", res["summary"])

    def test_web_search_handles_missing_key_and_api_failure(self) -> None:
        missing_cfg = Settings(tavily_api_key="your_tavily_api_key")
        with self.assertRaises(WebSearchError):
            search_web("latest ai news", settings=missing_cfg)

        cfg = Settings(tavily_api_key="tvly-test-key")
        with patch.dict(sys.modules, {"tavily": None}):
            with patch(
                "urllib.request.urlopen",
                side_effect=urllib.error.URLError("Tavily endpoint unreachable"),
            ):
                with self.assertRaises(WebSearchError) as ctx:
                    search_web("latest ai news", settings=cfg)
        self.assertIn("unreachable", str(ctx.exception).lower())


if __name__ == "__main__":
    unittest.main()
