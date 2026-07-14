from typing import Generic, TypeVar
from pydantic import BaseModel
from datetime import datetime
import uuid

T = TypeVar("T")


class MetaInfo(BaseModel):
    timestamp: datetime
    request_id: str
    cached_at: datetime | None = None


class SingleResponse(BaseModel, Generic[T]):
    data: T
    meta: MetaInfo


class Pagination(BaseModel):
    page: int
    limit: int
    total: int
    total_pages: int


class ListResponse(BaseModel, Generic[T]):
    data: list[T]
    pagination: Pagination
    meta: MetaInfo


class FieldError(BaseModel):
    field: str
    code: str
    message: str


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: list[FieldError] | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
    meta: MetaInfo


def make_meta(cached_at: datetime | None = None) -> MetaInfo:
    return MetaInfo(
        timestamp=datetime.utcnow(),
        request_id=str(uuid.uuid4()),
        cached_at=cached_at,
    )


def single_response(data: T, cached_at: datetime | None = None) -> dict:
    return {"data": data, "meta": make_meta(cached_at)}


def list_response(data: list[T], total: int, page: int = 1, limit: int = 20) -> dict:
    return {
        "data": data,
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "total_pages": (total + limit - 1) // limit,
        },
        "meta": make_meta(),
    }
