from __future__ import annotations

import ast
import json
import shutil
import subprocess
import sys
import tempfile
import textwrap
import time
import uuid
from typing import Any, Dict, Tuple

from ..core.config import Settings, get_settings

_MAX_OUTPUT_CHARS = 32768
_MAX_CODE_CHARS = 20000

_FORBIDDEN_IMPORTS = {
    "os",
    "sys",
    "subprocess",
    "socket",
    "http",
    "urllib",
    "requests",
    "httpx",
    "aiohttp",
    "pathlib",
    "shutil",
    "ctypes",
    "importlib",
    "builtins",
    "multiprocessing",
    "threading",
    "pty",
    "fcntl",
    "signal",
    "tempfile",
    "glob",
    "pickle",
    "marshal",
    "inspect",
    "code",
    "gc",
    "resource",
}

_FORBIDDEN_CALLS = {
    "open",
    "eval",
    "exec",
    "compile",
    "__import__",
    "getattr",
    "setattr",
    "delattr",
    "globals",
    "locals",
    "vars",
    "dir",
    "input",
    "breakpoint",
    "memoryview",
}

_ALLOWED_IMPORTS = {
    "math",
    "statistics",
    "random",
    "datetime",
    "decimal",
    "fractions",
    "itertools",
    "functools",
    "collections",
    "json",
    "re",
    "string",
    "heapq",
    "bisect",
    "time",
}


class SandboxUnavailableError(RuntimeError):
    """Raised when the isolated Python sandbox cannot execute code."""


def _validate_sandbox_ast(code: str) -> None:
    if len(code) > _MAX_CODE_CHARS:
        raise ValueError(f"Code exceeds maximum allowed length ({_MAX_CODE_CHARS} characters).")

    try:
        tree = ast.parse(code, mode="exec")
    except SyntaxError as exc:
        raise SyntaxError(f"SyntaxError: {exc.msg} (line {exc.lineno})") from exc

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root_mod = alias.name.split(".")[0]
                if root_mod in _FORBIDDEN_IMPORTS or root_mod not in _ALLOWED_IMPORTS:
                    raise PermissionError(
                        f"SecurityError: Import of '{alias.name}' is restricted in the Python sandbox."
                    )
        elif isinstance(node, ast.ImportFrom):
            mod = (node.module or "").split(".")[0]
            if mod in _FORBIDDEN_IMPORTS or mod not in _ALLOWED_IMPORTS:
                raise PermissionError(
                    f"SecurityError: Import from '{node.module}' is restricted in the Python sandbox."
                )
        elif isinstance(node, ast.Attribute):
            if node.attr.startswith("__") and node.attr.endswith("__"):
                raise PermissionError(
                    f"SecurityError: Access to '{node.attr}' is restricted in the Python sandbox."
                )
        elif isinstance(node, ast.Name):
            if node.id in _FORBIDDEN_CALLS:
                raise PermissionError(
                    f"SecurityError: Builtin '{node.id}' is restricted in the Python sandbox."
                )


def check_docker_sandbox_available(settings: Settings | None = None) -> Tuple[bool, str]:
    cfg = settings or get_settings()
    docker_bin = shutil.which("docker")
    if not docker_bin:
        return False, "Docker CLI is not installed in this environment."

    try:
        ping = subprocess.run(
            [docker_bin, "info", "--format", "{{.ServerVersion}}"],
            capture_output=True,
            text=True,
            timeout=3,
        )
        if ping.returncode != 0:
            return False, "Docker daemon is not running or unreachable."

        img_check = subprocess.run(
            [docker_bin, "image", "inspect", cfg.python_sandbox_image],
            capture_output=True,
            text=True,
            timeout=3,
        )
        if img_check.returncode != 0:
            return (
                False,
                f"Docker sandbox image '{cfg.python_sandbox_image}' is not built.",
            )
        return True, "Restricted Docker Python sandbox ready."
    except subprocess.TimeoutExpired:
        return False, "Timed out checking Docker daemon status."
    except OSError as exc:
        return False, f"Docker check failed: {exc}"


def get_sandbox_status(settings: Settings | None = None) -> Tuple[bool, str, str]:
    """Return (available, mode, human_message) for health & tool readiness."""
    cfg = settings or get_settings()
    mode = cfg.python_sandbox_mode
    docker_ok, docker_reason = check_docker_sandbox_available(cfg)

    if mode == "docker":
        return docker_ok, "docker", docker_reason

    if docker_ok and mode != "subprocess":
        return True, "docker", docker_reason

    python_bin = sys.executable or shutil.which("python3")
    if not python_bin:
        return False, "unavailable", "Python 3 interpreter not found for isolated subprocess sandbox."

    return (
        True,
        "subprocess",
        "Restricted child-process Python executor ready (separate process, AST/import/timeout limits; not a VM-grade OS container).",
    )


def _run_docker_sandbox(code: str, timeout: int, cfg: Settings) -> Dict[str, Any]:
    container_name = f"agentx-sandbox-{uuid.uuid4().hex[:12]}"
    docker_bin = shutil.which("docker") or "docker"

    cmd = [
        docker_bin,
        "run",
        "--rm",
        "--name",
        container_name,
        "--network",
        "none",
        "--memory",
        "128m",
        "--memory-swap",
        "128m",
        "--cpus",
        "0.5",
        "--pids-limit",
        "64",
        "--read-only",
        "--tmpfs",
        "/tmp:rw,noexec,nosuid,size=16m",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges",
        "-i",
        cfg.python_sandbox_image,
        "-",
    ]

    t0 = time.perf_counter()
    try:
        proc = subprocess.run(
            cmd,
            input=code,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        duration_ms = int(round((time.perf_counter() - t0) * 1000))
        return {
            "stdout": (proc.stdout or "")[:_MAX_OUTPUT_CHARS].rstrip(),
            "stderr": (proc.stderr or "")[:_MAX_OUTPUT_CHARS].rstrip(),
            "exitCode": proc.returncode,
            "status": "Completed" if proc.returncode == 0 else "Failed",
            "durationMs": duration_ms,
            "mode": "docker",
        }
    except subprocess.TimeoutExpired as exc:
        duration_ms = int(round((time.perf_counter() - t0) * 1000))
        try:
            subprocess.run([docker_bin, "kill", container_name], capture_output=True, timeout=3)
        except Exception:
            pass
        partial_out = exc.stdout or ""
        if isinstance(partial_out, bytes):
            partial_out = partial_out.decode("utf-8", errors="replace")
        return {
            "stdout": str(partial_out)[:_MAX_OUTPUT_CHARS].rstrip(),
            "stderr": f"TimeoutError: Execution exceeded {timeout}s Docker sandbox time limit.",
            "exitCode": 124,
            "status": "Timeout",
            "durationMs": duration_ms,
            "mode": "docker",
        }


def _build_subprocess_harness() -> str:
    allowed_sorted = sorted(_ALLOWED_IMPORTS)
    return textwrap.dedent(
        f"""
        import builtins as _bi
        import json as _json
        import socket as _socket
        import sys as _sys

        try:
            import resource as _resource
            _resource.setrlimit(_resource.RLIMIT_CPU, (15, 15))
            _resource.setrlimit(_resource.RLIMIT_FSIZE, (1024 * 1024, 1024 * 1024))
            _resource.setrlimit(_resource.RLIMIT_NOFILE, (32, 32))
            _resource.setrlimit(_resource.RLIMIT_AS, (256 * 1024 * 1024, 256 * 1024 * 1024))
        except Exception:
            pass

        def _blocked_network(*_args, **_kwargs):
            raise PermissionError("Network access is disabled in the Python sandbox.")
        _socket.socket = _blocked_network

        _ALLOWED = set({allowed_sorted!r})
        _REAL_IMPORT = _bi.__import__

        def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
            root = name.split(".")[0]
            if root not in _ALLOWED:
                raise ImportError(f"Module '{{name}}' is not allowed in sandbox.")
            return _REAL_IMPORT(name, globals, locals, fromlist, level)

        _SAFE_BUILTINS = {{
            "__import__": _safe_import,
            "abs": _bi.abs,
            "all": _bi.all,
            "any": _bi.any,
            "bin": _bi.bin,
            "bool": _bi.bool,
            "bytearray": _bi.bytearray,
            "bytes": _bi.bytes,
            "chr": _bi.chr,
            "complex": _bi.complex,
            "dict": _bi.dict,
            "divmod": _bi.divmod,
            "enumerate": _bi.enumerate,
            "filter": _bi.filter,
            "float": _bi.float,
            "format": _bi.format,
            "frozenset": _bi.frozenset,
            "hex": _bi.hex,
            "int": _bi.int,
            "isinstance": _bi.isinstance,
            "issubclass": _bi.issubclass,
            "iter": _bi.iter,
            "len": _bi.len,
            "list": _bi.list,
            "map": _bi.map,
            "max": _bi.max,
            "min": _bi.min,
            "next": _bi.next,
            "oct": _bi.oct,
            "ord": _bi.ord,
            "pow": _bi.pow,
            "print": _bi.print,
            "range": _bi.range,
            "repr": _bi.repr,
            "reversed": _bi.reversed,
            "round": _bi.round,
            "set": _bi.set,
            "slice": _bi.slice,
            "sorted": _bi.sorted,
            "str": _bi.str,
            "sum": _bi.sum,
            "tuple": _bi.tuple,
            "type": _bi.type,
            "zip": _bi.zip,
            "Exception": _bi.Exception,
            "ValueError": _bi.ValueError,
            "TypeError": _bi.TypeError,
            "ZeroDivisionError": _bi.ZeroDivisionError,
            "IndexError": _bi.IndexError,
            "KeyError": _bi.KeyError,
            "RuntimeError": _bi.RuntimeError,
        }}

        _user_code = _sys.stdin.read()
        _ns = {{"__builtins__": _SAFE_BUILTINS, "__name__": "__main__"}}
        _compiled = _bi.compile(_user_code, "<sandbox>", "exec")
        _bi.exec(_compiled, _ns, _ns)
        """
    ).strip()


def _run_isolated_subprocess_sandbox(code: str, timeout: int) -> Dict[str, Any]:
    t0 = time.perf_counter()
    try:
        _validate_sandbox_ast(code)
    except (ValueError, SyntaxError, PermissionError) as exc:
        return {
            "stdout": "",
            "stderr": str(exc),
            "exitCode": 1,
            "status": "Failed",
            "durationMs": int(round((time.perf_counter() - t0) * 1000)),
            "mode": "subprocess",
        }

    python_bin = sys.executable or shutil.which("python3") or "python3"
    harness = _build_subprocess_harness()

    with tempfile.TemporaryDirectory(prefix="agentx_py_") as tmpdir:
        try:
            proc = subprocess.run(
                [python_bin, "-I", "-c", harness],
                input=code,
                capture_output=True,
                text=True,
                timeout=timeout,
                cwd=tmpdir,
                env={"PATH": "", "PYTHONIOENCODING": "utf-8"},
            )
            duration_ms = int(round((time.perf_counter() - t0) * 1000))
            return {
                "stdout": (proc.stdout or "")[:_MAX_OUTPUT_CHARS].rstrip(),
                "stderr": (proc.stderr or "")[:_MAX_OUTPUT_CHARS].rstrip(),
                "exitCode": proc.returncode,
                "status": "Completed" if proc.returncode == 0 else "Failed",
                "durationMs": duration_ms,
                "mode": "subprocess",
            }
        except subprocess.TimeoutExpired as exc:
            duration_ms = int(round((time.perf_counter() - t0) * 1000))
            partial_out = exc.stdout or ""
            if isinstance(partial_out, bytes):
                partial_out = partial_out.decode("utf-8", errors="replace")
            return {
                "stdout": str(partial_out)[:_MAX_OUTPUT_CHARS].rstrip(),
                "stderr": f"TimeoutError: Execution exceeded {timeout}s isolated sandbox time limit.",
                "exitCode": 124,
                "status": "Timeout",
                "durationMs": duration_ms,
                "mode": "subprocess",
            }


def execute_python_in_sandbox(
    code: str,
    timeout_seconds: int | None = None,
    settings: Settings | None = None,
) -> Dict[str, Any]:
    """Execute Python code in an isolated container or restricted child process.

    Never executes arbitrary user code inside the main FastAPI process.
    """
    cfg = settings or get_settings()
    if not (code or "").strip():
        return {
            "stdout": "",
            "stderr": "ValidationError: Python code cannot be empty.",
            "exitCode": 1,
            "status": "Failed",
            "durationMs": 0,
        }

    timeout = max(5, min(60, int(timeout_seconds or cfg.tool_timeout_seconds)))
    available, mode, reason = get_sandbox_status(cfg)
    if not available:
        raise SandboxUnavailableError(f"Python execution sandbox is unavailable: {reason}")

    if mode == "docker":
        return _run_docker_sandbox(code, timeout, cfg)
    return _run_isolated_subprocess_sandbox(code, timeout)


def get_python_executor_tool(settings: Settings | None = None):
    from langchain_core.tools import tool

    @tool("python_sandbox")
    def python_sandbox(code: str) -> str:
        """Execute a Python 3 program inside a restricted, isolated environment and capture stdout, stderr, and exit code. Always print() final results."""
        result = execute_python_in_sandbox(code, settings=settings)
        return json.dumps(result, ensure_ascii=False)

    return python_sandbox
