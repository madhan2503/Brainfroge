from fastapi import APIRouter
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy import text

from app.database.session import engine

router = APIRouter(tags=["health"])


@router.get("/api/health")
def health() -> dict:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return {"status": "degraded", "database": "unavailable"}
    return {"status": "ok", "database": "connected"}
