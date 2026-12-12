from __future__ import annotations

import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

TESTS_DIR = Path(__file__).resolve().parent
BACKEND_DIR = TESTS_DIR.parent
for p in (str(TESTS_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.config import Settings
from app.tools.python_executor import SandboxUnavailableError, execute_python_in_sandbox


class TestPythonExecutor(unittest.TestCase):
    def test_real_subprocess_executes_python_and_captures_stdout(self) -> None:
        cfg = Settings(python_sandbox_mode="subprocess", tool_timeout_seconds=10)
        code = (
            "import math\n"
            "primes = [n for n in range(2, 10) if all(n % d != 0 for d in range(2, int(math.sqrt(n)) + 1))]\n"
            "print(primes)\n"
        )
        out = execute_python_in_sandbox(code, timeout_seconds=10, settings=cfg)
        self.assertEqual(out["status"], "Completed")
        self.assertEqual(out["exitCode"], 0)
        self.assertEqual(out["stdout"], "[2, 3, 5, 7]")
        self.assertEqual(out["mode"], "subprocess")

    def test_real_subprocess_captures_runtime_error(self) -> None:
        cfg = Settings(python_sandbox_mode="subprocess", tool_timeout_seconds=10)
        out = execute_python_in_sandbox("print(1 / 0)", settings=cfg)
        self.assertEqual(out["status"], "Failed")
        self.assertNotEqual(out["exitCode"], 0)
        self.assertIn("ZeroDivisionError", out["stderr"])

    def test_real_subprocess_blocks_dangerous_imports_and_builtins(self) -> None:
        cfg = Settings(python_sandbox_mode="subprocess")
        out_os = execute_python_in_sandbox("import os\nprint(os.getcwd())", settings=cfg)
        self.assertEqual(out_os["status"], "Failed")
        self.assertEqual(out_os["exitCode"], 1)
        self.assertIn("SecurityError", out_os["stderr"])

        out_open = execute_python_in_sandbox("print(open('/etc/passwd').read())", settings=cfg)
        self.assertEqual(out_open["status"], "Failed")
        self.assertIn("SecurityError", out_open["stderr"])

    def test_subprocess_timeout_is_caught_and_reported(self) -> None:
        cfg = Settings(python_sandbox_mode="subprocess", tool_timeout_seconds=5)
        with patch(
            "app.tools.python_executor.subprocess.run",
            side_effect=subprocess.TimeoutExpired(cmd="python3", timeout=5),
        ):
            out = execute_python_in_sandbox("while True: pass", timeout_seconds=5, settings=cfg)
        self.assertEqual(out["status"], "Timeout")
        self.assertEqual(out["exitCode"], 124)
        self.assertIn("TimeoutError", out["stderr"])

    def test_docker_flags_and_strict_mode(self) -> None:
        cfg = Settings(python_sandbox_mode="docker", python_sandbox_image="agentx-python-sandbox:latest")
        with patch(
            "app.tools.python_executor.check_docker_sandbox_available",
            return_value=(True, "Ready"),
        ), patch("app.tools.python_executor.shutil.which", return_value="/usr/bin/docker"), patch(
            "app.tools.python_executor.subprocess.run"
        ) as mock_run:
            mock_run.return_value = MagicMock(returncode=0, stdout="[2, 3, 5, 7]\n", stderr="")
            out = execute_python_in_sandbox("print([2, 3, 5, 7])", timeout_seconds=10, settings=cfg)

        self.assertEqual(out["status"], "Completed")
        self.assertEqual(out["stdout"], "[2, 3, 5, 7]")
        cmd_used = mock_run.call_args.args[0]
        self.assertIn("--network", cmd_used)
        self.assertIn("none", cmd_used)
        self.assertIn("--read-only", cmd_used)
        self.assertIn("--cap-drop", cmd_used)

        with patch(
            "app.tools.python_executor.check_docker_sandbox_available",
            return_value=(False, "Docker daemon unreachable"),
        ):
            with self.assertRaises(SandboxUnavailableError):
                execute_python_in_sandbox("print(1 + 1)", settings=cfg)


if __name__ == "__main__":
    unittest.main()
