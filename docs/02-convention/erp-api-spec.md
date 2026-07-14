# 이카운트 ERP 연동 API 스펙

> 상태: **미확정** — 이카운트 담당자 확인 필요  
> 영향 모듈: M2(입고재고), M3(수주견적), M4(출하물류)  
> 확정 전까지: Mock 인터페이스로 개발 진행

---

## 1. 확인이 필요한 항목 체크리스트

이카운트 ERP 담당자에게 아래 항목을 확인하세요.

### 1.1 인증 방식
- [ ] **API Key 방식** — 고정 키를 헤더에 전달
- [ ] **OAuth 2.0** — Access Token 발급·갱신
- [ ] **IP 화이트리스트** — MES 서버 IP 등록 필요 여부
- [ ] **세션 기반** — 로그인 후 쿠키/토큰 유지

```
확인 결과:
인증 방식: [여기에 기록]
헤더명:    [예: X-Api-Key, Authorization]
갱신 주기: [예: 24시간]
```

### 1.2 API 기본 정보
- [ ] Base URL (운영/개발 환경 각각)
- [ ] API 버전 (v1, v2 등)
- [ ] Rate Limit (분당 요청 수)
- [ ] 응답 포맷 (JSON / XML)
- [ ] 인코딩 (UTF-8 여부)
- [ ] 타임아웃 기준 (초)

```
확인 결과:
운영 Base URL:  https://[?].ecounterp.com/ECERP/
개발 Base URL:  https://[?].ecounterp.com/ECERP/
API 버전:       v2 (추정)
Rate Limit:    [초당/분당 ?건]
```

### 1.3 제공 API 목록 (MES 필요 항목)

| API | 용도 | 제공 여부 | 엔드포인트 |
|-----|------|:--------:|-----------|
| 입고 목록 조회 | M2 ERP 동기화 | ❓ | |
| 입고 등록 | M2 → ERP 전송 | ❓ | |
| 재고 잔량 조회 | M2 정합성 검증 | ❓ | |
| 수주 목록 조회 | M3 연동 | ❓ | |
| 수주 등록/변경 | M3 → ERP | ❓ | |
| 견적서 조회 | M3 참조 | ❓ | |
| 출하 지시 목록 | M4 연동 | ❓ | |
| 출하 완료 전송 | M4 → ERP | ❓ | |
| 거래처 목록 | M7 기준정보 | ❓ | |
| 품목 마스터 | M7 기준정보 | ❓ | |

---

## 2. 연동 데이터 매핑 (확인 필요)

### 2.1 입고 데이터 매핑

| MES 필드 | ERP 필드 | 비고 |
|---------|---------|------|
| `inbounds.item_code` | `[ERP 품목코드 필드명?]` | |
| `inbounds.lot_no` | `[ERP LOT 번호 필드명?]` | MES 생성 → ERP 전달 |
| `inbounds.qty` | `[ERP 수량 필드명?]` | |
| `inbounds.inbound_at` | `[ERP 입고일 필드명?]` | |
| `inbounds.supplier_id` | `[ERP 거래처코드 필드명?]` | |
| `inbounds.erp_ref` | `[ERP 전표번호 필드명?]` | ERP 생성 후 MES에 저장 |

### 2.2 수주 데이터 매핑

| MES 필드 | ERP 필드 | 비고 |
|---------|---------|------|
| `orders.order_no` | `[ERP 수주번호?]` | |
| `orders.customer_id` | `[ERP 거래처코드?]` | |
| `orders.delivery_date` | `[ERP 납기일?]` | |
| `orders.status` | `[ERP 수주상태?]` | 상태값 매핑 필요 |

### 2.3 출하 데이터 매핑

| MES 필드 | ERP 필드 | 비고 |
|---------|---------|------|
| `shipments.shipment_no` | `[ERP 출하번호?]` | |
| `shipments.lot_no` | `[ERP LOT?]` | |
| `shipments.actual_ship_dt` | `[ERP 출하일?]` | |

---

## 3. 동기화 방식 결정 (선택 필요)

### 옵션 A — MES 주기적 Pull (권장)
```
ERP → MES: 매 60분 Polling (입고/수주/거래처)
MES → ERP: 이벤트 발생 시 즉시 Push (출하완료 등)
충돌 시: MES 우선 (MES가 SoR)
```

### 옵션 B — ERP Webhook Push
```
이카운트가 Webhook 지원 여부 확인 필요
```

### 옵션 C — 파일 기반 (최후 수단)
```
CSV/Excel 정기 파일 교환
이카운트 자동 내보내기 스케줄 설정
```

**선택 결과:** `[옵션 A / B / C]`

---

## 4. Mock 인터페이스 (ERP 스펙 확정 전 개발용)

ERP API 스펙 확정 전까지 아래 Mock 인터페이스로 개발을 진행합니다.  
`backend/app/services/erp_mock_service.py`에 구현.

```python
# erp_mock_service.py — ERP 연동 Mock
class ERPMockService:
    """이카운트 ERP 연동 Mock. 실제 API 확정 후 erp_service.py로 교체."""

    async def get_inbounds(self, from_dt: datetime) -> list[ERPInbound]:
        return [
            ERPInbound(
                erp_ref="ERP-2026-001",
                item_code="MAT-001",
                qty=100.0,
                unit="KG",
                inbound_at=datetime.now(),
                supplier_code="SUP-001",
            )
        ]

    async def push_shipment(self, shipment: Shipment) -> str:
        # ERP 전표번호 반환
        return f"ERP-SHIP-{shipment.shipment_no}"

    async def get_orders(self, from_dt: datetime) -> list[ERPOrder]:
        return []

    async def get_master_items(self) -> list[ERPItem]:
        return []
```

### Mock 환경변수

```bash
# .env.local
ERP_API_URL=mock
ERP_API_KEY=mock-key
ERP_USE_MOCK=true          # true면 Mock 서비스 사용
```

---

## 5. 실제 연동 후 교체 계획

1. 이카운트 담당자 미팅 → 위 체크리스트 확인
2. 이 문서 업데이트 (확인 결과 기록)
3. `erp_service.py` 실제 구현 (Mock과 동일 인터페이스)
4. `.env.local`에서 `ERP_USE_MOCK=false`로 전환
5. ERP 연동 통합 테스트

---

## 6. 담당자 연락처 (기록용)

```
이카운트 ERP 담당자:  [이름]
연락처:              [전화/이메일]
미팅 일정:           [날짜]
확인 완료 일자:       [날짜]
```
