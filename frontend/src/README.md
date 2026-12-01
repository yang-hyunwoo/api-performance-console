# API Performance Console — v1.0.0-rc.1

로컬 단일 사용자용 API 성능 테스트 및 모니터링 도구. Step 63 기반 릴리스 후보이며 정식 출시 승인은 보류한다.

## 설치 및 실행 (Windows PowerShell)
Node.js 22.16 이상, npm, k6 설치가 필요하다. 검증한 Node 버전은 22.16.0이다. 의존성 버전은 소스 import에 맞춰 새로 구성했으며 실제 설치 및 빌드 검증 전이다. 기존 프로젝트의 lockfile이 있으면 먼저 호환성을 비교한다.

```powershell
node --version
npm --version
k6 version
cd backend
npm install
npm run dev
```
별도 터미널에서 패키지 루트 기준:
```powershell
cd frontend
npm install
npm run dev
```
브라우저에서 http://localhost:5173 접속. API는 http://127.0.0.1:4000. 포트 및 UI Origin을 임의로 변경하면 접근 제어가 실패한다. 외부 공개 금지.

k6가 PATH에 없다면 백엔드 시작 전에 `$env:K6_PATH = 'C:\Program Files\k6\k6.exe'`를 설정한다. 실제 설치 경로를 확인한다.

## 검증 및 빌드
backend에서 `npm run verify`, `npm run build`, frontend에서 `npm run build`. 빌드 성공 후 backend에서 `npm start`, frontend에서 `npm run preview` (개발 서버 종료 후). 기존 73개 회귀 테스트는 Node 22.16.0과 전역 TypeScript로 재실행하여 통과했다. npm 설치, 전체 타입 검사 및 실제 브라우저/k6 검증은 미수행이다. lockfile은 설치 검증 후 생성 및 커밋한다.

## 사용 순서
프로젝트 및 API 등록 → 허용 서버/실행 정책 설정 → 단일 API 또는 시나리오 → 선택적 모니터링 → 실행 결과 및 이력 → HTML 보고서. Collection은 사용자 확인 기반 순차 실행이다. 대시보드는 기간 및 프로젝트별 조회를 지원한다.

## 설정과 데이터
`ENVIRONMENT.md`, `RELEASE-CHECKLIST.md`, `CHANGELOG.md` 참고. 백엔드는 항상 동일한 작업 디렉터리에서 시작한다. `.local/`(SQLite), `data/`(프로젝트), `generated/`, `reports/`는 사용자 데이터이며 덮어쓰지 않는다. 브라우저 LocalStorage는 동일 Origin에서 유지된다. 설정 화면에서 각 영역을 백업한 뒤 업그레이드한다. 실행 중인 서버를 종료한 뒤 원본 디렉터리도 별도 보관한다. 복원 파일에는 민감한 내부 주소 등이 있을 수 있다.

## 제한
로컬 전용, 사용자 인증 및 네트워크 격리 없음. 운영 대상 부하 테스트는 정책상 차단. 허가된 대상만 테스트한다. Node.js/.NET/Python/Go 모니터링은 보류. 실제 exporter, 브라우저, k6, 메모리 및 대용량 성능 검증 필요. 라이선스는 소유자가 결정할 사항이며 임의로 지정하지 않았다.
