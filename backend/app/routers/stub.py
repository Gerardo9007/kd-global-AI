"""M2~M10 기본 Stub 라우터 — 실 구현 전 200 응답 반환"""
from fastapi import APIRouter, Depends
from app.core.deps import get_current_user, require_roles
from app.schemas.common import list_response, single_response

router = APIRouter()

# ── M2 입고재고관리 ──────────────────────────────────────────────────
@router.get("/receipts")
async def list_receipts(user=Depends(get_current_user)):
    return list_response([], total=0)

@router.post("/receipts", status_code=201)
async def create_receipt(user=Depends(get_current_user)):
    return single_response({"receipt_id": "RCP-STUB-001", "lot_id": "LOT-STUB-001"})

@router.get("/inventory")
async def get_inventory(user=Depends(get_current_user)):
    return list_response([], total=0)

# ── M4 출하물류관리 ──────────────────────────────────────────────────
@router.get("/shipments")
async def list_shipments(user=Depends(get_current_user)):
    return list_response([], total=0)

@router.post("/shipments", status_code=201)
async def create_shipment(user=Depends(get_current_user)):
    return single_response({"shipment_id": "SHP-STUB-001"})

# ── M6 사용자/시스템 ──────────────────────────────────────────────────
@router.get("/users")
async def list_users(user=Depends(require_roles(["system_admin", "manager"]))):
    return list_response([], total=0)

@router.get("/roles")
async def list_roles(user=Depends(require_roles(["system_admin"]))):
    return list_response([], total=0)

@router.get("/audit-logs")
async def list_audit_logs(user=Depends(require_roles(["system_admin", "manager"]))):
    return list_response([], total=0)

# ── M7 기준정보관리 ──────────────────────────────────────────────────
@router.get("/items")
async def list_items(user=Depends(get_current_user)):
    # TODO: ERP 연동 (이카운트 API 스펙 확정 후)
    return list_response([], total=0)

@router.get("/vendors")
async def list_vendors(user=Depends(get_current_user)):
    # TODO: ERP 연동
    return list_response([], total=0)

# ── M8 데이터관리 ─────────────────────────────────────────────────────
@router.get("/data-stats")
async def get_data_stats(user=Depends(get_current_user)):
    return single_response({"qualityScore": 94, "erpSyncRate": 87, "backupRate": 100})

@router.get("/erp/sync-status")
async def get_erp_sync_status(user=Depends(get_current_user)):
    # TODO: ERP 연동
    return single_response({"status": "stub", "message": "ERP API 스펙 확정 후 연동 예정"})

# ── M9 AI Agent ───────────────────────────────────────────────────────
@router.get("/ai-agents")
async def list_ai_agents(user=Depends(get_current_user)):
    return list_response([], total=0)

@router.post("/ai/query")
async def ai_query(user=Depends(get_current_user)):
    return single_response({"answer": "[Mock] AI 응답 — 실 연동 후 RAG 기반 응답 제공 예정"})

# ── M10 KPI — routers/kpi.py 로 이전됨 ───────────────────────────────
