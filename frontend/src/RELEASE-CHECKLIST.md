# Release gate — v1.0.0

- [x] 63번 소스 기반 패키지 구성
- [x] Node 22.16.0 자동화 회귀 테스트 73개 통과
- [x] 설치/환경/변경 이력 문서
- [ ] npm install 및 lockfile 생성, 의존성 보안 검토
- [ ] 백엔드/프론트엔드 전체 타입 검사 및 빌드
- [ ] Windows에서 실제 k6 단일 API/시나리오 실행 및 취소
- [ ] 실제 브라우저 E2E, Collection, HTML 보고서
- [ ] 기존 SQLite 마이그레이션 및 실제 백업 복원 확인
- [ ] 실제 exporter 및 다중 대상 장애 격리 확인
- [ ] 메모리 및 대용량 데이터 성능 검증
- [ ] 라이선스 결정 및 정식 출시 승인

모든 필수 검증 완료 후 양쪽 package.json, VERSION, Sidebar 버전을 1.0.0으로 변경하고 lockfile 갱신, 테스트 및 패키징을 반복한다. 현재 RC는 정식 릴리스가 아니다.
