# 환경 변수
백엔드 시작 전에 셸에서 설정한다. 자동 .env 로딩은 구성하지 않았다.

| 변수 | 의미 |
|---|---|
| K6_PATH | k6 실행 파일 경로. 기본 k6 (PATH 검색) |
| K6_EXECUTION_POLICIES | Origin별 JSON 실행 정책. 로컬 외 대상은 명시 정책 및 허용 서버 등록 필요 |
| MONITORING_AUTH_TARGET_<SHA256> | 대상별 Basic 또는 Bearer Authorization 값. projectId, target.id, target.provider, target.url 배열의 JSON 문자열 SHA256 대문자 hex |

PowerShell 예시 (실제 허가된 개발 대상에 맞춰 수정):
```powershell
$env:K6_EXECUTION_POLICIES = '{"http://192.168.1.10:8080":{"environment":"development","maxVus":10,"maxSeconds":60,"maxRate":20,"allowDelete":false}}'
```
production 정책은 부하 테스트 차단. 인증이 필요한 원격 모니터링은 HTTPS 필수. 실제 비밀번호 및 토큰을 소스, 백업 또는 문서에 넣지 않는다. k6 자식 환경 변수는 Allowlist 방식이며 HTTP_PROXY 등의 자동 상속은 차단된다.
