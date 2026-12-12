from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..services.execution_service import ExecutionService


def build_executions_router(execution_service: ExecutionService) -> APIRouter:
    router = APIRouter(prefix="/api", tags=["executions"])

    @router.get("/executions")
    def list_executions():
        return execution_service.list_executions()

    @router.get("/executions/{execution_id}")
    def get_execution(execution_id: str):
        item = execution_service.get_execution(execution_id)
        if not item:
            raise HTTPException(status_code=404, detail="Execution record not found.")
        return item

    @router.delete("/executions/{execution_id}")
    def delete_execution(execution_id: str):
        deleted = execution_service.delete_execution(execution_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Execution record not found.")
        return {"deleted": True}

    return router
