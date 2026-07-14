# Phase 3 목업 명세서 — 경동글로벌텍 MES

> 작성일: 2026-05-28  
> 단계: Phase 3 (목업 개발)  
> 수준: Dynamic

---

## 1. 목업 구조

```
mockup/
├── pages/          # HTML 목업 페이지 (12개)
│   ├── index.html          → 진입점 (대시보드로 리다이렉트)
│   ├── login.html          → 로그인
│   ├── dashboard.html      → M1. AI 대시보드
│   ├── inventory.html      → M2. 입고재고관리
│   ├── quotation.html      → M3. 수주견적AI관리
│   ├── shipment.html       → M4. 출하물류관리
│   ├── process.html        → M5. 공정관리
│   ├── admin.html          → M6. 사용자/시스템관리
│   ├── master.html         → M7. 기준정보관리
│   ├── data-mgmt.html      → M8. 데이터관리
│   ├── ai-agent.html       → M9. AI Agent 통합관리
│   └── kpi.html            → M10. KPI 관리
├── styles/
│   └── main.css            → 디자인 시스템 (CSS 변수 + 전체 컴포넌트)
├── scripts/
│   └── app.js              → 공통 JS (MES 네임스페이스)
└── data/                   # JSON Mock 데이터 (10개)
    ├── dashboard.json
    ├── inventory.json
    ├── quotation.json
    ├── shipment.json
    ├── process.json
    ├── admin.json
    ├── master.json
    ├── data-mgmt.json
    ├── ai-agent.json
    └── kpi.json
```

---

## 2. 디자인 시스템

### 2-1. 컬러 팔레트

| 토큰 | 값 | 용도 |
|------|----|------|
| `--color-primary` | `#1E40AF` | 경동 블루 (주요 액션) |
| `--color-secondary` | `#0F766E` | 티얼 (보조) |
| `--color-normal` | `#16A34A` | 🟢 정상 |
| `--color-warning` | `#CA8A04` | 🟡 주의 |
| `--color-critical` | `#DC2626` | 🔴 위험 |
| `--color-info` | `#2563EB` | ℹ 정보 |

### 2-2. 레이아웃 셸

```
┌──────────────────── GNB (56px, 고정) ───────────────────┐
│ 로고 | 검색 | 위험알람 | 알림 | 사용자 | 다크모드        │
├──── LNB ────┬─────────── Content ───────────────────────┤
│  220px      │  10개 모듈 콘텐츠 영역                      │
│  (접기 가능)│                                             │
└─────────────┴────────────────────────────────────────────┘
```

### 2-3. 공통 컴포넌트

| 컴포넌트 | 클래스 | 설명 |
|---------|--------|------|
| 알람 배너 | `.alert-banner` | critical 강제 노출 (BR-4) |
| 요약 카드 | `.summary-card.normal/warning/critical` | 4대 KPI 카드 |
| 상태 배지 | `.badge.normal/warning/critical/approved` | 색+아이콘+텍스트 3중 표기 |
| 필터 바 | `.filter-bar` | 검색+셀렉트+버튼 표준 레이아웃 |
| 데이터 테이블 | `.table-wrapper > table` | 정렬/필터/페이지네이션 |
| 차트 영역 | `.chart-area > .chart-bar` | Pure CSS 막대차트 |
| 모달 | `.modal-overlay > .modal` | MES.modal.open/close |
| 토스트 | `.toast.success/warning/error` | MES.toast.show |
| 서브탭 | `.tabs > .tab` | 탭 전환 (initTabs) |
| 프로그레스 | `.progress > .progress-bar[data-value]` | 애니메이션 자동 |

---

## 3. 모듈별 화면 목록

### M1. AI 대시보드
- 알람 배너 (위험 알람 강제 노출)
- 필터 바 (기간 세그먼트: 오늘/주/월/지정, 공정/라인 셀렉트)
- 4대 요약 카드 (생산/품질/설비/출하)
- 차트 2×2: 공정별 생산량, 설비 현황판, 불량 트렌드, 출하 일정
- 활성 알람 테이블

### M2. 입고재고관리
- 서브탭 5개: 입고등록/LOT이력/재고현황/데이터관리/공급처분석
- 재고 경보 섹션 (위험/주의 구분)
- AI Agent 채팅 패널

### M3. 수주견적AI관리
- 견적 목록 (정확도 배지: 🟢±5% / 🟡경고 / ⏳분석중)
- 새 견적 마법사 모달 (6단계 스텝퍼)
- AI 분석 진행 프로그레스 (단계별)
- 견적서 + BOM 트리 + 승인 워크플로우
- SHAP 영향요인 분석 수평 막대

### M4. 출하물류관리
- 탭 4개: 출하관리/LOT추적/검사결과/클레임분석
- 달력 뷰 (월별 출하 건수)
- 품질 게이트 (잠금 LOT 처리)
- AI Agent 플로팅 패널

### M5. 공정관리
- 서브탭 6개: 실적등록/실적현황/실시간모니터링/작업조건/이력/분석
- POP 터치 UI (공정 선택 그리드 + 큰 키패드)
- 설비 현황 그리드 + IoT 센서 게이지
- WPS/PQR 표준 vs 실측 비교

### M6. 사용자/시스템관리
- 서브탭 4개: 사용자관리/권한관리/감사로그/시스템설정
- 역할×모듈 권한 매트릭스 (체크박스)
- RBAC 역할: 시스템관리자/생산관리자/영업담당/현장작업자

### M7. 기준정보관리
- 서브탭 5개: 품목/거래처/설비/공정/코드 마스터
- 품목 유형별 배지 (원자재/반제품/완제품/소모품)
- IoT 연결 상태 펄스 애니메이션

### M8. 데이터관리
- 서브탭 4개: 데이터현황/백업복원/이카운트연동/데이터품질
- Digital Thread 5단계 연결 게이지
- 이카운트 ERP 연동 오류 강조

### M9. AI Agent 통합관리
- 서브탭 4개: Agent현황/실행이력/RAG지식베이스/모델관리
- Agent 상태 테이블 (활성/정지/오류)
- RAG 문서 카테고리별 벡터화율

### M10. KPI 관리
- 서브탭 3개: KPI대시보드/KPI설정/리포트
- 반원 SVG 게이지 (달성률 시각화)
- 드릴다운 모달 + 공정별 상세
- 프레젠테이션 모드 (전체화면)

---

## 4. JS API (window.MES)

```javascript
MES.toast.show(message, type, duration)   // 토스트 알림
MES.toast.success(message)                // 성공 토스트
MES.toast.warning(message)               // 경고 토스트
MES.toast.error(message)                 // 오류 토스트

MES.modal.open(id)                        // 모달 열기
MES.modal.close(id)                       // 모달 닫기

MES.loadData(filename)                    // JSON 데이터 로드 (async)
MES.renderBarChart(container, data, opts) // CSS 막대차트 렌더
MES.renderTable(tbody, rows, columns)     // 테이블 렌더
MES.animateProgress(barEl, targetPct)     // 프로그레스 애니메이션
MES.startAutoRefresh(intervalMs, callback)// 자동 갱신 시작
```

---

## 5. Next.js 컴포넌트 매핑

| 목업 HTML 구조 | Next.js 컴포넌트 예정 |
|---------------|----------------------|
| `.shell` | `app/layout.tsx` |
| `.gnb` | `components/layout/GNB.tsx` |
| `.lnb` | `components/layout/LNB.tsx` |
| `.summary-card` | `components/ui/SummaryCard.tsx` |
| `.alert-banner` | `components/ui/AlertBanner.tsx` |
| `.filter-bar` | `components/ui/FilterBar.tsx` |
| `.badge` | `components/ui/StatusBadge.tsx` |
| `.chart-area` | `components/ui/BarChart.tsx` |
| `.table-wrapper` | `components/ui/DataTable.tsx` |
| `.modal-overlay` | `components/ui/Modal.tsx` |
| `.tabs` | `components/ui/Tabs.tsx` |
| 공정 선택 그리드 | `components/process/ProcessSelector.tsx` |
| 설비 현황판 | `components/dashboard/EquipmentBoard.tsx` |
| SHAP 막대 | `components/quotation/ShapBarChart.tsx` |
| BOM 트리 | `components/quotation/BomTree.tsx` |

---

## 6. 검증 체크리스트

- [x] 10개 모듈 HTML 목업 생성 완료
- [x] 공통 CSS 디자인 시스템 (main.css) 구축
- [x] 공통 JS 인터랙션 (app.js) 구축
- [x] JSON Mock 데이터 10개 생성
- [x] GNB/LNB 공통 네비게이션 일관성
- [x] 상태 배지 색+아이콘+텍스트 3중 표기 (WCAG 2.1 AA)
- [x] 다크모드 지원 (CSS 변수 기반)
- [x] 반응형 브레이크포인트 (모바일/태블릿/데스크탑)
- [x] Next.js 컴포넌트 매핑 문서 작성
- [ ] 실제 브라우저 열어 UX 플로우 검증 (다음 단계)
- [ ] 이해관계자 피드백 수집 (다음 단계)

---

## 7. 다음 단계

**Phase 4: API 설계/구현**
- 목업의 JSON 데이터 구조 → REST API 스키마 확정
- FastAPI 엔드포인트 설계
- DB 스키마 (PostgreSQL + MongoDB) 연동
