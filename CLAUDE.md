# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**KD Global Tec (경동글로벌텍)** — 제조AI 특화 스마트공장 MES 프로젝트

- **도메인**: 금속가공 / 고정밀 산업장비 (반응기·교반기·건조기) 주문 제작 (ETO)
- **파이프라인 레벨**: Dynamic
- **현재 단계**: Phase 4 완료 (API 명세) → Phase 5 (디자인 시스템) 예정

### 핵심 문서
- `docs/intro.md` — 프로젝트 및 회사 소개
- `docs/problem.md` — 해결하려는 문제 정의
- `docs/spec.md` — 시스템 기능 명세 (p.39~43 기능구조도 기반)
- `[사업계획서]...pdf` — 원본 사업계획서 (62페이지)

## Development Context

- **소스 코드 없음** — 기획 문서 작성 완료, 이제 Phase 1 스키마 설계 단계
- 새 기능 개발 전: `/pdca plan {기능명}` 으로 플랜 먼저 수립
- 파이프라인 진행: `/dynamic` 명령 사용

## System Architecture (확정 예정)

| 영역 | 기술 스택 |
|------|----------|
| Frontend | Next.js + TypeScript |
| Backend API | FastAPI (Python) |
| AI/ML | YOLO v8, XGBoost, RAG (LangChain) |
| CAD 연동 | Autodesk API (DWG/PDF) |
| DB (관계형) | PostgreSQL |
| DB (비정형) | MongoDB |
| Cache | Redis |
| IoT/PLC | LS산전 XBC-DN32H + Ethernet |
| Cloud | AWS (EC2, RDS, S3, Redis) |

> ⚠️ 아키텍처 확정 후 dev 실행 명령, 환경변수, 테스트 방법을 이 파일에 추가할 것

## 10대 기능 모듈 (spec.md 기반)

1. AI 대시보드
2. 입고재고관리 (AI Agent 포함)
3. 수주견적AI관리 (CAD → 자동견적)
4. 출하물류관리 (AI Agent 포함)
5. 공정관리 (IoT 연동)
6. 사용자/시스템관리
7. 기준정보관리
8. 데이터관리
9. AI Agent 통합관리
10. KPI 관리
