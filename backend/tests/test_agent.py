from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Any, List
from unittest.mock import MagicMock, patch

TESTS_DIR = Path(__file__).resolve().parent
BACKEND_DIR = TESTS_DIR.parent
for p in (str(TESTS_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from conftest import FakeHTTPResponse, ensure_langchain_stubs_if_missing

ensure_langchain_stubs_if_missing()
from langchain_core.messages import AIMessage  # noqa: E402

from app.agents.agent import AgentXAgent  # noqa: E402
from app.agents.graph import AgentXGraphRunner  # noqa: E402
from app.core.config import Settings, normalize_sqlalchemy_url, validate_required_config  # noqa: E402
from app.core.errors import sanitize_error_message  # noqa: E402
from app.database.repository import SQLAlchemyRepository, SQLiteRepository  # noqa: E402
from app.models.execution import HAS_SQLALCHEMY  # noqa: E402
from app.services.chat_service import ChatService  # noqa: E402
from app.services.execution_service import ExecutionService  # noqa: E402


class _ScriptedLLM:
    """Deterministic LLM double simulating Groq tool-calling message turns."""

    def __init__(self, responses: List[AIMessage]) -> None:
        self._responses = list(responses)
        self.calls: List[List[Any]] = []
        self.bound_tools: List[Any] = []

    def bind_tools(self, tools: List[Any]) -> "_ScriptedLLM":
        self.bound_tools = list(tools)
        return self

    def invoke(self, messages: List[Any]) -> AIMessage:
        self.calls.append(list(messages))
        if not self._responses:
            return AIMessage(content="Completed.")
        return self._responses.pop(0)


class TestAgentBehaviorAndOrchestration(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmpdir.name, "test_agentx.db")
        self.repo = SQLiteRepository(self.db_path)
        self.exec_svc = ExecutionService(self.repo)
        self.cfg = Settings(
            groq_api_key="gsk-test",
            tavily_api_key="tvly-test",
            python_sandbox_mode="subprocess",
        )

    def tearDown(self) -> None:
        self.repo.close()
        self.tmpdir.cleanup()

    def test_a_no_tool_required_for_conversational_question(self) -> None:
        """Test A: 'What is artificial intelligence?' must answer directly without invoking tools."""
        llm = _ScriptedLLM(
            [AIMessage(content="Artificial intelligence is the simulation of human intelligence by machines.")]
        )
        agent = AgentXAgent(settings=self.cfg, llm_override=llm)
        chat = ChatService(self.repo, self.exec_svc, settings=self.cfg, runner=agent.runner)

        res = chat.handle_chat(conversation_id="conv-a", message="What is artificial intelligence?")
        self.assertEqual(res["message"]["toolCalls"], [])
        self.assertEqual(res["execution"]["tools"], "direct_llm")
        self.assertEqual(res["execution"]["calls"], 0)
        self.assertEqual(res["execution"]["toolLogs"], [])
        self.assertIn("Artificial intelligence", res["message"]["content"])

    def test_b_tool_required_selects_and_executes_calculator(self) -> None:
        """Test B: 'What is 1250 multiplied by 48?' must invoke calculator and feed real output back."""
        llm = _ScriptedLLM(
            [
                AIMessage(
                    content="",
                    tool_calls=[{"id": "tc1", "name": "calculator", "args": {"expression": "1250 * 48"}}],
                ),
                AIMessage(content="1,250 multiplied by 48 equals 60,000."),
            ]
        )
        runner = AgentXGraphRunner(settings=self.cfg, llm_override=llm)
        chat = ChatService(self.repo, self.exec_svc, settings=self.cfg, runner=runner)

        res = chat.handle_chat(conversation_id="conv-b", message="What is 1250 multiplied by 48?")
        self.assertEqual(len(res["message"]["toolCalls"]), 1)
        self.assertEqual(res["message"]["toolCalls"][0]["tool"], "calculator")
        self.assertEqual(res["execution"]["toolLogs"][0]["toolName"], "calculator")
        self.assertIn("60,000", llm.calls[1][-1].content)
        self.assertIn("60,000", res["message"]["content"])

    def test_multistep_india_population_and_five_percent(self) -> None:
        """Mandatory multi-step test: search India's population, then compute 5% via calculator."""
        fake_payload = {
            "answer": "India's population is 1,450,935,791.",
            "results": [
                {
                    "title": "Worldometers India Population",
                    "url": "https://www.worldometers.info/world-population/india-population/",
                    "content": "Population of India: 1,450,935,791",
                }
            ],
        }
        llm = _ScriptedLLM(
            [
                AIMessage(
                    content="",
                    tool_calls=[{"id": "tc1", "name": "web_search", "args": {"query": "India latest population estimate"}}],
                ),
                AIMessage(
                    content="",
                    tool_calls=[{"id": "tc2", "name": "calculator", "args": {"expression": "5% of 1450935791"}}],
                ),
                AIMessage(
                    content="India's estimated population is 1,450,935,791 and 5% of that population is 72,546,789.55."
                ),
            ]
        )
        runner = AgentXGraphRunner(settings=self.cfg, llm_override=llm)
        chat = ChatService(self.repo, self.exec_svc, settings=self.cfg, runner=runner)

        with patch.dict(sys.modules, {"tavily": None}):
            with patch("urllib.request.urlopen", return_value=FakeHTTPResponse(fake_payload)):
                res = chat.handle_chat(
                    conversation_id="conv-multi",
                    message="Search for India's latest population estimate and calculate 5% of that population.",
                )

        tools_invoked = [tc["tool"] for tc in res["message"]["toolCalls"]]
        self.assertEqual(tools_invoked, ["web_search", "calculator"])
        self.assertEqual(len(res["execution"]["toolLogs"]), 2)
        self.assertEqual(res["message"]["sources"][0]["url"], "https://www.worldometers.info/world-population/india-population/")
        self.assertIn("72,546,789.55", llm.calls[2][-1].content)

    def test_python_execution_inside_agent(self) -> None:
        llm = _ScriptedLLM(
            [
                AIMessage(
                    content="",
                    tool_calls=[
                        {"id": "tc1", "name": "python_sandbox", "args": {"code": "print([2, 3, 5, 7, 11])"}}
                    ],
                ),
                AIMessage(content="The prime numbers are `[2, 3, 5, 7, 11]`."),
            ]
        )
        runner = AgentXGraphRunner(settings=self.cfg, llm_override=llm)
        chat = ChatService(self.repo, self.exec_svc, settings=self.cfg, runner=runner)

        res = chat.handle_chat(conversation_id="conv-py", message="Run Python to print primes up to 11.")
        self.assertEqual(res["message"]["toolCalls"][0]["tool"], "python_sandbox")
        self.assertIn("[2, 3, 5, 7, 11]", llm.calls[1][-1].content)
        self.assertEqual(res["execution"]["toolLogs"][0]["status"], "Completed")

    def test_tool_failure_recovery_does_not_crash_agent(self) -> None:
        llm = _ScriptedLLM(
            [
                AIMessage(
                    content="",
                    tool_calls=[{"id": "tc1", "name": "web_search", "args": {"query": "breaking news"}}],
                ),
                AIMessage(content="Web search is currently unavailable; here is a fallback response."),
            ]
        )
        no_tavily_cfg = Settings(groq_api_key="gsk-test", tavily_api_key="")
        runner = AgentXGraphRunner(settings=no_tavily_cfg, llm_override=llm)
        chat = ChatService(self.repo, self.exec_svc, settings=no_tavily_cfg, runner=runner)

        res = chat.handle_chat(conversation_id="conv-fail", message="Search breaking news")
        self.assertEqual(res["execution"]["status"], "Successful")
        failed_events = [e for e in res["execution"]["events"] if e["event_type"] == "TOOL_FAILED"]
        self.assertEqual(len(failed_events), 1)
        self.assertEqual(res["execution"]["toolLogs"][0]["status"], "Failed")

        # Also verify invalid math recovery inside agent
        llm_math = _ScriptedLLM(
            [
                AIMessage(
                    content="",
                    tool_calls=[{"id": "tc1", "name": "calculator", "args": {"expression": "42 / 0"}}],
                ),
                AIMessage(content="Division by zero is undefined."),
            ]
        )
        chat_math = ChatService(
            self.repo,
            self.exec_svc,
            settings=self.cfg,
            runner=AgentXGraphRunner(settings=self.cfg, llm_override=llm_math),
        )
        res_math = chat_math.handle_chat(conversation_id="conv-div0", message="Divide 42 by 0")
        self.assertEqual(res_math["execution"]["toolLogs"][0]["status"], "Failed")
        self.assertIn("zero", (res_math["execution"]["toolLogs"][0]["errorMessage"] or "").lower())

        # Verify python_sandbox runtime error emits TOOL_FAILED event and recovers cleanly
        llm_py = _ScriptedLLM(
            [
                AIMessage(
                    content="",
                    tool_calls=[{"id": "tc1", "name": "python_sandbox", "args": {"code": "print(1 / 0)"}}],
                ),
                AIMessage(content="The Python script raised ZeroDivisionError."),
            ]
        )
        chat_py = ChatService(
            self.repo,
            self.exec_svc,
            settings=self.cfg,
            runner=AgentXGraphRunner(settings=self.cfg, llm_override=llm_py),
        )
        res_py = chat_py.handle_chat(conversation_id="conv-pyfail", message="Run 1/0 in Python")
        py_failed_events = [e for e in res_py["execution"]["events"] if e["event_type"] == "TOOL_FAILED"]
        self.assertEqual(len(py_failed_events), 1)
        self.assertEqual(res_py["execution"]["toolLogs"][0]["status"], "Failed")

    def test_persistence_across_repo_reopen_and_tool_logs(self) -> None:
        llm = _ScriptedLLM(
            [
                AIMessage(
                    content="",
                    tool_calls=[{"id": "tc1", "name": "calculator", "args": {"expression": "10 + 15"}}],
                ),
                AIMessage(content="The result is 25."),
            ]
        )
        runner = AgentXGraphRunner(settings=self.cfg, llm_override=llm)
        chat = ChatService(self.repo, self.exec_svc, settings=self.cfg, runner=runner)

        events: List[dict] = []
        res = chat.handle_chat(conversation_id="persist-1", message="Compute 10 + 15", on_event=events.append)
        self.assertIn("AGENT_DECISION", [e["event_type"] for e in events])
        self.assertIn("TOOL_COMPLETED", [e["event_type"] for e in events])

        self.repo.rename_conversation("persist-1", "Renamed Thread")
        self.repo.close()

        reopened = SQLiteRepository(self.db_path)
        try:
            conv = reopened.get_conversation("persist-1")
            self.assertIsNotNone(conv)
            assert conv is not None
            self.assertEqual(conv["title"], "Renamed Thread")
            self.assertEqual(len(conv["messages"]), 2)
            saved_exec = ExecutionService(reopened).get_execution(res["execution"]["id"])
            self.assertIsNotNone(saved_exec)
            assert saved_exec is not None
            self.assertEqual(len(saved_exec["toolLogs"]), 1)
            self.assertEqual(saved_exec["toolLogs"][0]["toolName"], "calculator")
        finally:
            reopened.close()
            self.repo = SQLiteRepository(self.db_path)

    def test_placeholder_config_and_secret_redaction(self) -> None:
        placeholder_cfg = Settings(
            groq_api_key="your_groq_api_key",
            tavily_api_key="your_tavily_api_key",
            database_url="your_postgresql_connection_string",
        )
        self.assertFalse(placeholder_cfg.groq_configured)
        self.assertFalse(placeholder_cfg.tavily_configured)
        self.assertFalse(placeholder_cfg.is_postgres)
        self.assertEqual(len(validate_required_config(placeholder_cfg)), 2)

        self.assertEqual(
            normalize_sqlalchemy_url("postgres://user:pw@localhost:5432/agentx"),
            "postgresql+psycopg://user:pw@localhost:5432/agentx",
        )
        redacted = sanitize_error_message(
            "Error postgresql://admin:secret@host/db gsk_1234567890abcdef tvly-abcdef123456"
        )
        self.assertNotIn("secret", redacted)
        self.assertNotIn("gsk_1234567890abcdef", redacted)
        self.assertNotIn("tvly-abcdef123456", redacted)


@unittest.skipUnless(HAS_SQLALCHEMY, "SQLAlchemy not installed in current Python runtime")
class TestSQLAlchemyPersistence(unittest.TestCase):
    def test_sqlalchemy_persists_conversations_executions_and_tool_logs(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            repo = SQLAlchemyRepository(f"sqlite:///{os.path.join(tmpdir, 'orm.db')}")
            exec_svc = ExecutionService(repo)
            cfg = Settings(groq_api_key="gsk-test", tavily_api_key="tvly-test")
            llm = _ScriptedLLM(
                [
                    AIMessage(
                        content="",
                        tool_calls=[{"id": "tc1", "name": "calculator", "args": {"expression": "sqrt(144)"}}],
                    ),
                    AIMessage(content="12"),
                ]
            )
            chat = ChatService(repo, exec_svc, settings=cfg, runner=AgentXGraphRunner(settings=cfg, llm_override=llm))
            res = chat.handle_chat(conversation_id="orm-1", message="sqrt(144)")
            saved = exec_svc.get_execution(res["execution"]["id"])
            self.assertIsNotNone(saved)
            assert saved is not None
            self.assertEqual(len(saved["toolLogs"]), 1)


if __name__ == "__main__":
    unittest.main()
