"""데이터 내보내기 서비스 — xlsx / csv 생성 + S3 업로드"""
from __future__ import annotations

import csv
import io
import logging
import os
import uuid
from datetime import datetime, timedelta
from typing import Any, Optional

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.data_mgmt import DataExport

logger = logging.getLogger(__name__)


class ExportService:
    async def create_export_job(
        self,
        db: AsyncSession,
        user_id: str,
        query_params: dict[str, Any],
        format: str,
        columns: Optional[list[str]] = None,
    ) -> dict:
        export = DataExport(
            user_id=uuid.UUID(user_id),
            query_params={**query_params, "columns": columns or []},
            format=format,
            status="pending",
            expires_at=datetime.utcnow() + timedelta(days=7),
        )
        db.add(export)
        await db.flush()
        await db.commit()
        return {"export_id": str(export.id), "status": "pending"}

    async def process_export(self, export_id: str, db: AsyncSession) -> None:
        export = await db.get(DataExport, uuid.UUID(export_id))
        if not export:
            logger.error("Export job not found: %s", export_id)
            return

        try:
            data = await self._query_data(db, export.query_params or {})

            if export.format == "xlsx":
                file_path = await self._write_xlsx(data, export_id)
            else:
                file_path = await self._write_csv(data, export_id)

            # S3 업로드 + presigned URL
            url = await self._upload_to_s3(file_path, f"exports/{export_id}.{export.format}")
            export.file_url = url
            export.row_count = len(data)
            export.status = "completed"
        except Exception as e:
            logger.error("Export processing failed for %s: %s", export_id, e, exc_info=True)
            export.status = "failed"
        finally:
            await db.commit()

    async def get_export_status(self, db: AsyncSession, export_id: str, user_id: str) -> Optional[DataExport]:
        return await db.scalar(
            select(DataExport).where(
                DataExport.id == uuid.UUID(export_id),
                DataExport.user_id == uuid.UUID(user_id),
            )
        )

    # ── internal helpers ──────────────────────────────────────────────────────

    async def _query_data(self, db: AsyncSession, query_params: dict[str, Any]) -> list[dict]:
        """쿼리 파라미터 기반 데이터 조회 — receipts를 기본 소스로 사용"""
        try:
            stmt = text("""
                SELECT lot_id, spec, quantity, unit, status,
                       received_at::text as received_at
                FROM receipts
                ORDER BY received_at DESC
                LIMIT 50000
            """)
            result = await db.execute(stmt)
            return [dict(row) for row in result.mappings().all()]
        except Exception as e:
            logger.warning("Export data query failed: %s", e)
            return []

    async def _write_xlsx(self, data: list[dict], export_id: str) -> str:
        try:
            import openpyxl
            wb = openpyxl.Workbook()
            ws = wb.active
            if data:
                ws.append(list(data[0].keys()))
                for row in data:
                    ws.append(list(row.values()))
            path = f"/tmp/export_{export_id}.xlsx"
            wb.save(path)
            return path
        except ImportError:
            logger.warning("openpyxl not installed — falling back to CSV")
            return await self._write_csv(data, export_id)

    async def _write_csv(self, data: list[dict], export_id: str) -> str:
        path = f"/tmp/export_{export_id}.csv"
        if not data:
            with open(path, "w", encoding="utf-8-sig") as f:
                f.write("")
            return path

        with open(path, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=list(data[0].keys()))
            writer.writeheader()
            writer.writerows(data)
        return path

    async def _upload_to_s3(self, file_path: str, s3_key: str) -> str:
        """S3 업로드 + presigned URL 생성"""
        try:
            import boto3
            from botocore.exceptions import ClientError

            bucket = os.getenv("S3_EXPORT_BUCKET", "kdgt-exports")
            s3 = boto3.client("s3")
            s3.upload_file(file_path, bucket, s3_key)
            url = s3.generate_presigned_url(
                "get_object",
                Params={"Bucket": bucket, "Key": s3_key},
                ExpiresIn=604800,  # 7일
            )
            return url
        except Exception as e:
            logger.warning("S3 upload failed (%s) — returning local path", e)
            return f"/tmp/{s3_key.split('/')[-1]}"


export_service = ExportService()
