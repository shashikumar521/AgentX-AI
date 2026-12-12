from __future__ import annotations

import logging
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from .errors import DatabaseConnectionError, sanitize_error_message

logger = logging.getLogger("agentx")


class RequestSizeLimitMiddleware(BaseHTTPMiddleware):
    """Rejects oversized JSON payloads cleanly before parsing."""

    def __init__(self, app, max_bytes: int = 1024 * 1024) -> None:
        super().__init__(app)
        self.max_bytes = max_bytes

    async def dispatch(self, request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > self.max_bytes:
                    return JSONResponse(
                        status_code=413,
                        content={"error": "Request body exceeds maximum allowed size."},
                    )
            except ValueError:
                pass
        return await call_next(request)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_request: Request, exc: RequestValidationError):
        first = exc.errors()[0] if exc.errors() else {}
        loc = ".".join(str(part) for part in first.get("loc", []) if part != "body")
        msg = first.get("msg", "Invalid request parameters.")
        detail = f"{loc}: {msg}" if loc else msg
        return JSONResponse(status_code=422, content={"error": detail, "detail": detail})

    @app.exception_handler(DatabaseConnectionError)
    async def database_exception_handler(_request: Request, exc: DatabaseConnectionError):
        logger.error("Database connection error: %s", sanitize_error_message(str(exc)))
        msg = sanitize_error_message(str(exc))
        return JSONResponse(status_code=503, content={"error": msg, "detail": msg})

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception):
        logger.exception("Unhandled backend error: %s", exc)
        msg = "Internal server error. Please verify backend configuration and retry."
        return JSONResponse(status_code=500, content={"error": msg, "detail": msg})
