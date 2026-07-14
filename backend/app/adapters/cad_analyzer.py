"""CAD 도면 분석 Adapter — ABC 인터페이스 + MockCADAnalyzer"""
import asyncio
import uuid
from abc import ABC, abstractmethod
from typing import Callable, Awaitable


class CADAnalyzerBase(ABC):
    """
    CAD 도면 분석 인터페이스.
    Mock ↔ Autodesk+YOLO+OCR 실 구현체를 코드 변경 없이 교체 가능하도록 설계.
    """

    @abstractmethod
    async def analyze(
        self,
        file_key: str,
        drawing_id: str,
        job_id: str,
        progress_callback: Callable[[str, int], Awaitable[None]],
    ) -> dict:
        """
        도면 분석 실행.

        Args:
            file_key:          MinIO/S3 오브젝트 키
            drawing_id:        PostgreSQL drawings.id (UUID 문자열)
            job_id:            분석 작업 ID (drawing_analysis_jobs.id)
            progress_callback: async fn(step_name, progress_pct) — 각 단계 진행률 콜백

        Returns:
            {
                "features": list[dict],   # Feature 목록 (MongoDB 저장용)
                "accuracy": float,        # ±% 예측 정확도
                "warnings": list[str]
            }
        """
        ...


# ── Mock 구현 ────────────────────────────────────────────────────────────────

_MOCK_FEATURES = [
    {
        "feature_id": None,
        "shape": "hole",
        "label_ko": "홀",
        "dimension": {"diameter": 12},
        "material": "SUS304",
        "thickness": 12.0,
        "confidence": 0.92,
        "bbox": {"x": 120.5, "y": 340.2, "width": 24.0, "height": 24.0},
        "layer": "shape",
    },
    {
        "feature_id": None,
        "shape": "flange",
        "label_ko": "플랜지",
        "dimension": {"diameter": 200, "bolt_circle": 160},
        "material": "SUS304",
        "thickness": 16.0,
        "confidence": 0.88,
        "bbox": {"x": 50.0, "y": 100.0, "width": 200.0, "height": 200.0},
        "layer": "shape",
    },
    {
        "feature_id": None,
        "shape": "nozzle",
        "label_ko": "노즐",
        "dimension": {"diameter": 50, "length": 150},
        "material": "SUS316L",
        "thickness": 8.0,
        "confidence": 0.65,   # < 0.7 → needs_review = True (BR-2)
        "bbox": {"x": 300.0, "y": 200.0, "width": 60.0, "height": 160.0},
        "layer": "shape",
    },
]

# (step_name, label_ko, 시뮬레이션 딜레이 초)
_STEPS = [
    ("autodesk_parse", "Autodesk 도면 파싱", 0.8),
    ("yolo_detect",    "YOLO 형상 인식",    1.2),
    ("ocr_extract",    "OCR 치수 추출",     0.7),
    ("feature_refine", "Feature 정제",      0.3),
]


class MockCADAnalyzer(CADAnalyzerBase):
    """
    총 ~3초 딜레이로 분석 단계를 시뮬레이션하고 Mock Feature 목록을 반환.
    실 Autodesk/YOLO/OCR 연동 전 개발·테스트용 구현체.
    """

    async def analyze(
        self,
        file_key: str,
        drawing_id: str,
        job_id: str,
        progress_callback: Callable[[str, int], Awaitable[None]],
    ) -> dict:
        for step_name, _label, delay in _STEPS:
            await progress_callback(step_name, 0)
            await asyncio.sleep(delay * 0.5)
            await progress_callback(step_name, 50)
            await asyncio.sleep(delay * 0.5)
            await progress_callback(step_name, 100)

        features = []
        for f in _MOCK_FEATURES:
            item = dict(f)
            item["feature_id"] = str(uuid.uuid4())
            item["drawing_id"] = drawing_id
            item["is_corrected"] = False
            item["needs_review"] = item["confidence"] < 0.7   # BR-2
            item["correction_history"] = []
            features.append(item)

        return {
            "features": features,
            "accuracy": 9.2,    # BR-1: > 5% → accuracy_status = warning
            "warnings": [],
        }


def get_cad_analyzer() -> CADAnalyzerBase:
    """
    환경변수 AI_ADAPTER_MODE 에 따라 분석기 구현체를 반환.
    mock(기본) 또는 real — real 은 향후 AutodeskYOLOAnalyzer 구현 후 교체.
    """
    from app.core.config import settings
    mode = getattr(settings, "AI_ADAPTER_MODE", "mock")
    if mode == "real":
        raise NotImplementedError(
            "실 Autodesk+YOLO 어댑터 미구현 — AI_ADAPTER_MODE=mock 으로 설정하세요."
        )
    return MockCADAnalyzer()
