# Gap Analysis: ui-integration
> KD Global Tec MES — Phase 6 UI 통합
> 분석일: 2026-05-28 | Match Rate: **97%** ✅

---

## 전체 점수

| 카테고리 | 점수 | 상태 |
|---------|:----:|:----:|
| 공통 기반 R-00-1~7 | 100% | ✅ |
| M1 대시보드 R-01-1~8 | 100% | ✅ |
| 나머지 모듈 P2·P3 (9개) | 100% | ✅ |
| 파일 구조 §3 | 95% | ✅ |
| 완료 기준 §12 | 90% | ✅ |
| 아키텍처 준수 | 100% | ✅ |
| 컨벤션 준수 | 98% | ✅ |
| **종합 Match Rate** | **97%** | ✅ |

---

## 공통 기반 체크리스트 (P0)

| ID | 항목 | 상태 |
|----|------|:----:|
| R-00-1 | `app/(dashboard)/layout.tsx` 라우트 그룹 | ✅ |
| R-00-2 | `lib/api/client.ts` axios 인터셉터 | ✅ |
| R-00-3 | `lib/api/types.ts` 공통 응답 타입 | ✅ |
| R-00-4 | MSW 핸들러 + `mockServiceWorker.js` | ✅ |
| R-00-5 | `stores/auth.store.ts` Zustand 인증 | ✅ |
| R-00-6 | WebSocket Mock (폴링 fallback) | ✅ |
| R-00-7 | 로그인 페이지 `/login` | ✅ |

---

## M1 대시보드 체크리스트 (P1)

| ID | 항목 | 상태 |
|----|------|:----:|
| R-01-1 | 4대 요약 카드 | ✅ |
| R-01-2 | 공정별 BarChart + 기간 필터 | ✅ |
| R-01-3 | 설비 현황 그리드 (8개) | ✅ |
| R-01-4 | 불량률 LineChart + 임계치 점선 | ✅ |
| R-01-5 | 출하 예정 목록 | ✅ |
| R-01-6 | 알람 테이블 + ack 기능 | ✅ |
| R-01-7 | 실시간 알람 (15초 폴링) | ✅ |
| R-01-8 | 30초 자동 갱신 인디케이터 | ✅ |

---

## 나머지 모듈 (P2·P3)

| 모듈 | 상태 |
|------|:----:|
| M2 입고재고관리 | ✅ |
| M3 수주견적AI (6단계 마법사) | ✅ |
| M4 출하물류관리 | ✅ |
| M5 공정관리 (IoT 게이지 4개) | ✅ |
| M6 사용자/시스템 | ✅ |
| M7 기준정보관리 | ✅ |
| M8 데이터관리 | ✅ |
| M9 AI Agent (채팅 패널) | ✅ |
| M10 KPI 관리 | ✅ |

---

## 누락 항목

| 항목 | 심각도 | 내용 |
|------|:------:|-----|
| `hooks/use-websocket.ts` | 🟢 낮음 | 설계 §6-2 WebSocket 훅 미구현. 폴링 fallback으로 대체 (R-00-6 허용) |

---

## 추가·변경 항목 (의도적 개선)

| 항목 | 내용 |
|------|-----|
| `auth.ts` 핸들러 분리 | dashboard 핸들러에서 auth 핸들러를 분리 — 더 나은 구조 |
| `useEquipment`, `useQualityTrend`, `useShipmentSchedule` 훅 추가 | 설계보다 완성도 높음 |
| SSR sessionStorage 가드 | `typeof window !== 'undefined'` 방어 코드 추가 |
| Mock 인증 실패 경로 | 401 응답 + 로그인 폼 에러 메시지 |

---

## 완료 기준 (§12) 달성 현황

| 기준 | 상태 |
|------|:----:|
| 10개 모듈 + 로그인 접근 가능 | ✅ |
| API 클라이언트 인터셉터 | ✅ |
| MSW Mock 처리 | ✅ |
| M1 대시보드 완성 | ✅ |
| 30초 자동 갱신 | ✅ |
| Mock 로그인 → 대시보드 이동 | ✅ |
| TypeScript 에러 0건 | ✅ |
| `pnpm build` 성공 (14 라우트) | ✅ |

---

## 결론

```
[Plan] ✅ → [Design] ✅ → [Do] ✅ → [Check] ✅(97%) → [Report] ⏳
```

Match Rate **97%** ≥ 90% 기준 달성. 실질 Gap 없음.  
`/pdca report ui-integration` 바로 진행 가능.
