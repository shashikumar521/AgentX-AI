from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
BACKEND_DIR = TESTS_DIR.parent
for p in (str(TESTS_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

try:
    from fastapi.testclient import TestClient
    from app.main import create_app

    HAS_FASTAPI = True
except ImportError:
    HAS_FASTAPI = False


@unittest.skipUnless(HAS_FASTAPI, "FastAPI/httpx not installed in current Python runtime")
class TestFastAPIEndpoints(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmpdir.name, "api_test.db")
        self.app = create_app(db_path=self.db_path)
        self.client = TestClient(self.app)

    def tearDown(self) -> None:
        self.tmpdir.cleanup()

    def test_health_status_and_tools_endpoints(self) -> None:
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        body = health.json()
        self.assertIn("services", body)
        self.assertTrue(body["databaseConnected"])
        self.assertIn("failedTasks", body)

        status = self.client.get("/api/agent/status")
        self.assertEqual(status.status_code, 200)
        status_body = status.json()
        self.assertIn("activeTools", status_body)
        self.assertIn("calculator", status_body["activeTools"])
        self.assertIn("LangGraph", status_body["orchestrator"])

        tools = self.client.get("/api/tools")
        self.assertEqual(tools.status_code, 200)
        self.assertEqual(len(tools.json()), 3)

    def test_calculator_and_python_endpoints(self) -> None:
        ok = self.client.post("/api/tools/calculate", json={"expression": "(15 + 5) * 4 + sqrt(144)"})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["value"], 92)

        bad_zero = self.client.post("/api/tools/calculate", json={"expression": "10 / 0"})
        self.assertEqual(bad_zero.status_code, 400)
        self.assertIn("zero", bad_zero.json()["detail"].lower())

        bad_sqrt = self.client.post("/api/tools/calculate", json={"expression": "sqrt(-9)"})
        self.assertEqual(bad_sqrt.status_code, 400)

        py_ok = self.client.post("/api/tools/python", json={"code": "print(sum([1, 2, 3, 4]))"})
        self.assertEqual(py_ok.status_code, 200)
        self.assertEqual(py_ok.json()["stdout"], "10")
        self.assertEqual(py_ok.json()["exitCode"], 0)

    def test_conversations_crud_and_executions_endpoints(self) -> None:
        created = self.client.post("/api/conversations", json={"title": "Test Thread"})
        self.assertEqual(created.status_code, 201)
        conv_id = created.json()["id"]

        renamed = self.client.patch(f"/api/conversations/{conv_id}", json={"title": "Updated Title"})
        self.assertEqual(renamed.status_code, 200)
        self.assertEqual(renamed.json()["title"], "Updated Title")

        execs = self.client.get("/api/executions")
        self.assertEqual(execs.status_code, 200)
        self.assertIsInstance(execs.json(), list)

        deleted = self.client.delete(f"/api/conversations/{conv_id}")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(self.client.get(f"/api/conversations/{conv_id}").status_code, 404)


@unittest.skipUnless(
    HAS_FASTAPI and bool(os.getenv("GROQ_API_KEY")) and bool(os.getenv("TAVILY_API_KEY")),
    "Requires FastAPI + live GROQ_API_KEY and TAVILY_API_KEY",
)
class TestLiveIntegration(unittest.TestCase):
    def test_live_agent_chat(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            app = create_app(db_path=os.path.join(tmpdir, "live.db"))
            client = TestClient(app)
            res = client.post(
                "/api/agent/chat",
                json={"message": "What is 1250 multiplied by 48? Use the calculator tool."},
            )
            self.assertEqual(res.status_code, 200)
            self.assertIn("60,000", res.json()["message"]["content"])


if __name__ == "__main__":
    unittest.main()
