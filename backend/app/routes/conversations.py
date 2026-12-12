from __future__ import annotations

import uuid

from fastapi import APIRouter, HTTPException

from ..database.repository import BaseRepository
from ..schemas import ConversationCreateRequest, ConversationRenameRequest


def build_conversations_router(repo: BaseRepository) -> APIRouter:
    router = APIRouter(prefix="/api", tags=["conversations"])

    @router.get("/conversations")
    def list_conversations():
        return repo.list_conversations()

    @router.post("/conversations", status_code=201)
    def create_conversation(body: ConversationCreateRequest):
        conv_id = f"conv-{uuid.uuid4().hex[:10]}"
        return repo.create_conversation(conv_id, body.title)

    @router.get("/conversations/{conversation_id}")
    def get_conversation(conversation_id: str):
        conv = repo.get_conversation(conversation_id)
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        return conv

    @router.patch("/conversations/{conversation_id}")
    def rename_conversation(conversation_id: str, body: ConversationRenameRequest):
        conv = repo.rename_conversation(conversation_id, body.title)
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        return conv

    @router.delete("/conversations/{conversation_id}")
    def delete_conversation(conversation_id: str):
        deleted = repo.delete_conversation(conversation_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        return {"deleted": True}

    @router.post("/conversations/{conversation_id}/clear")
    def clear_conversation(conversation_id: str):
        conv = repo.clear_conversation_messages(conversation_id)
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        return conv

    return router
