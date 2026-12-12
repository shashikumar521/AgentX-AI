from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List
from urllib.parse import urlparse

from ..core.config import Settings, get_settings
from ..core.errors import sanitize_error_message


class WebSearchError(RuntimeError):
    """Raised when live Tavily web search cannot be completed."""


def _extract_website_name(url: str) -> str:
    try:
        host = urlparse(url).hostname or ""
        return host.removeprefix("www.") or "web"
    except Exception:
        return "web"


def search_web(
    query: str,
    max_results: int = 5,
    settings: Settings | None = None,
    timeout_seconds: int | None = None,
) -> Dict[str, Any]:
    """Perform real external web search using the Tavily Search API."""
    cfg = settings or get_settings()
    cleaned_query = (query or "").strip()
    if not cleaned_query:
        raise WebSearchError("Search query cannot be empty.")

    if not cfg.tavily_configured:
        raise WebSearchError(
            "Tavily Search API is unavailable: TAVILY_API_KEY is not configured on the server."
        )

    timeout = timeout_seconds or cfg.tool_timeout_seconds
    t0 = time.perf_counter()

    raw_response: Dict[str, Any]
    try:
        from tavily import TavilyClient  # type: ignore

        client = TavilyClient(api_key=cfg.tavily_api_key)
        raw_response = client.search(
            query=cleaned_query,
            search_depth="basic",
            max_results=max(1, min(max_results, 10)),
            include_answer=True,
        )
    except ImportError:
        payload = json.dumps(
            {
                "api_key": cfg.tavily_api_key,
                "query": cleaned_query,
                "search_depth": "basic",
                "max_results": max(1, min(max_results, 10)),
                "include_answer": True,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://api.tavily.com/search",
            data=payload,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw_response = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403):
                raise WebSearchError("Tavily API key is invalid or unauthorized.") from exc
            if exc.code == 429:
                raise WebSearchError("Tavily Search rate limit exceeded. Please retry shortly.") from exc
            raise WebSearchError(f"Tavily Search service error (HTTP {exc.code}).") from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            raise WebSearchError("Tavily Search request timed out or network was unreachable.") from exc
    except Exception as exc:
        msg = sanitize_error_message(str(exc))
        if "401" in msg or "Unauthorized" in msg or "Invalid API" in msg:
            raise WebSearchError("Tavily API key is invalid or unauthorized.") from exc
        if "timeout" in msg.lower():
            raise WebSearchError("Tavily Search request timed out.") from exc
        raise WebSearchError(f"Tavily Search unavailable: {msg[:200]}") from exc

    if not isinstance(raw_response, dict):
        raw_response = {}

    results_raw: List[Dict[str, Any]] = raw_response.get("results") or []
    formatted_results: List[Dict[str, Any]] = []
    for item in results_raw:
        url = str(item.get("url") or "").strip()
        if not url or not url.startswith(("http://", "https://")):
            continue
        snippet = str(item.get("content") or "").strip()
        formatted_results.append(
            {
                "source_title": str(item.get("title") or _extract_website_name(url)),
                "website_name": _extract_website_name(url),
                "source_url": url,
                "relevant_snippets": [snippet] if snippet else [],
            }
        )

    duration_ms = int(round((time.perf_counter() - t0) * 1000))
    answer = str(raw_response.get("answer") or "").strip()

    if not formatted_results and not answer:
        return {
            "query": cleaned_query,
            "summary": f'No web search results were found for "{cleaned_query}".',
            "results": [],
            "execution_duration_ms": duration_ms,
        }

    summary = answer or "\n".join(
        f"- {r['source_title']}: {r['relevant_snippets'][0][:220]}"
        for r in formatted_results[:3]
        if r["relevant_snippets"]
    )
    return {
        "query": cleaned_query,
        "summary": summary,
        "results": formatted_results,
        "execution_duration_ms": duration_ms,
    }


def get_web_search_tool(settings: Settings | None = None):
    from langchain_core.tools import tool

    @tool("web_search")
    def web_search(query: str) -> str:
        """Search the internet via Tavily for current events, facts, statistics, exchange rates, or documentation. Returns titles, URLs, and snippets."""
        data = search_web(query, max_results=5, settings=settings)
        return json.dumps(data, ensure_ascii=False)

    return web_search
