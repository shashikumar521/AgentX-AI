from __future__ import annotations

import ast
import math
import operator
import re
import time
from typing import Any, Callable, Dict

_BINARY_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}

_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_SAFE_FUNCTIONS: Dict[str, Callable[..., float]] = {
    "sqrt": math.sqrt,
    "abs": abs,
    "round": round,
}

_SAFE_CONSTANTS: Dict[str, float] = {
    "pi": math.pi,
    "e": math.e,
}

_MAX_EXPR_LENGTH = 500
_MAX_EXPONENT = 1000


class CalculationError(ValueError):
    """Raised when a mathematical expression is invalid or unsafe."""


def _normalize_expression(raw: str) -> str:
    expr = raw.strip()
    if not expr:
        raise CalculationError("Expression cannot be empty.")
    if len(expr) > _MAX_EXPR_LENGTH:
        raise CalculationError("Expression exceeds maximum allowed length (500 characters).")

    # Strip thousands-separator commas (e.g. 1,450,935) without breaking round(x, 2) argument commas
    expr = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", expr)
    expr = expr.replace("×", "*").replace("÷", "/").replace("^", "**")
    # Convert unicode square root √(x) or √x into sqrt(...)
    expr = re.sub(r"√\s*\(", "sqrt(", expr)
    expr = re.sub(r"√\s*([0-9]+(?:\.[0-9]+)?)", r"sqrt(\1)", expr)

    # Support natural percentage phrases: "5% of 1450935791" -> "((5 * 0.01) * 1450935791)"
    expr = re.sub(
        r"(\d+(?:\.\d+)?)\s*%\s*of\s*([+-]?\d+(?:\.\d+)?|\([^)]+\))",
        r"((\1 * 0.01) * \2)",
        expr,
        flags=re.IGNORECASE,
    )
    # Support standalone percentages like "5%" -> "(5 * 0.01)"
    expr = re.sub(r"(\d+(?:\.\d+)?)\s*%", r"(\1 * 0.01)", expr)
    return expr


def _eval_ast_node(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval_ast_node(node.body)

    if isinstance(node, ast.Constant):
        if isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return float(node.value)
        raise CalculationError("Only numeric constants are supported.")

    if isinstance(node, ast.Name):
        key = node.id.lower()
        if key in _SAFE_CONSTANTS:
            return _SAFE_CONSTANTS[key]
        raise CalculationError(f"Unsupported identifier '{node.id}' in expression.")

    if isinstance(node, ast.UnaryOp):
        op_fn = _UNARY_OPS.get(type(node.op))
        if op_fn is None:
            raise CalculationError("Unsupported unary operator.")
        return op_fn(_eval_ast_node(node.operand))

    if isinstance(node, ast.BinOp):
        op_fn = _BINARY_OPS.get(type(node.op))
        if op_fn is None:
            raise CalculationError("Unsupported binary operator.")
        left = _eval_ast_node(node.left)
        right = _eval_ast_node(node.right)

        if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)) and right == 0:
            raise CalculationError("Division by zero is not allowed.")
        if isinstance(node.op, ast.Pow) and abs(right) > _MAX_EXPONENT:
            raise CalculationError(f"Exponent exceeds safe magnitude limit ({_MAX_EXPONENT}).")

        try:
            result = op_fn(left, right)
        except OverflowError as exc:
            raise CalculationError("Numeric overflow during calculation.") from exc
        if not math.isfinite(result):
            raise CalculationError("Calculation produced a non-finite result.")
        return float(result)

    if isinstance(node, ast.Call):
        if not isinstance(node.func, ast.Name) or node.keywords:
            raise CalculationError("Unsupported function call syntax.")
        fn_name = node.func.id.lower()
        fn = _SAFE_FUNCTIONS.get(fn_name)
        if fn is None:
            raise CalculationError(f"Function '{node.func.id}' is not permitted.")
        if fn_name == "sqrt":
            if len(node.args) != 1:
                raise CalculationError("sqrt() expects exactly 1 numeric argument.")
            arg = _eval_ast_node(node.args[0])
            if arg < 0:
                raise CalculationError("Square root of a negative number is not supported.")
            return float(fn(arg))
        if fn_name == "abs":
            if len(node.args) != 1:
                raise CalculationError("abs() expects exactly 1 numeric argument.")
            return float(fn(_eval_ast_node(node.args[0])))
        if fn_name == "round":
            if len(node.args) not in (1, 2):
                raise CalculationError("round() expects 1 or 2 numeric arguments.")
            val = _eval_ast_node(node.args[0])
            digits = int(_eval_ast_node(node.args[1])) if len(node.args) == 2 else 0
            digits = max(-15, min(15, digits))
            return float(fn(val, digits))

    raise CalculationError("Unsupported syntax or operation in mathematical expression.")


def calculate_expression(expression: str) -> Dict[str, Any]:
    """Safely evaluate a mathematical expression without eval()."""
    t0 = time.perf_counter()
    normalized = _normalize_expression(expression)
    try:
        tree = ast.parse(normalized, mode="eval")
    except SyntaxError as exc:
        raise CalculationError(
            "Invalid calculation expression. Use numbers, +, -, *, /, %, **, sqrt(), and ( )."
        ) from exc

    value = _eval_ast_node(tree)
    if value.is_integer() and abs(value) < 1e15:
        formatted = f"{int(value):,}"
        numeric_value: int | float = int(value)
    else:
        rounded = round(value, 8)
        formatted = f"{rounded:,.8f}".rstrip("0").rstrip(".")
        numeric_value = rounded

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "expression": expression.strip(),
        "normalized_expression": normalized,
        "value": numeric_value,
        "formatted": formatted,
        "duration_ms": duration_ms,
    }


def get_calculator_tool():
    from langchain_core.tools import tool

    @tool("calculator")
    def calculator(expression: str) -> str:
        """Evaluate an accurate mathematical expression (+, -, *, /, %, **, sqrt(), parentheses, decimals, percentages). Use this for all arithmetic instead of mental math."""
        result = calculate_expression(expression)
        return f"{result['expression']} = {result['formatted']} (raw={result['value']})"

    return calculator
