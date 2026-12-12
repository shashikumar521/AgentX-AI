from __future__ import annotations

import logging
import sys

from .errors import sanitize_error_message


class _SecretRedactingFilter(logging.Filter):
    """Ensure API keys, bearer tokens, and database URLs never appear in logs."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = sanitize_error_message(record.msg)
        if record.args:
            try:
                formatted = record.getMessage()
                record.msg = sanitize_error_message(formatted)
                record.args = ()
            except Exception:
                pass
        return True


def setup_logging(level: int = logging.INFO) -> logging.Logger:
    """Configure root AgentX logger once with redacted structured formatting."""
    logger = logging.getLogger("agentx")
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(
            logging.Formatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s")
        )
        handler.addFilter(_SecretRedactingFilter())
        logger.addHandler(handler)
    logger.setLevel(level)
    logger.propagate = False
    return logger


def get_logger(name: str = "agentx") -> logging.Logger:
    setup_logging()
    return logging.getLogger(name if name.startswith("agentx") else f"agentx.{name}")
