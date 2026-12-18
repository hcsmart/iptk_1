# IPTK MES 작업 지침

일평기연 MES — 정적 HTML/JS + Supabase. GitHub Pages 로 공개 배포되는 저장소다.

## 항상 지킬 것

- **모든 날짜·시간은 한국 시간(Asia/Seoul) 기준.**
  - 화면에서 "오늘"은 `new Date().toLocaleDateString('sv-SE')` (YYYY-MM-DD, 그 PC 의 시간대).
    `new Date().toISOString().slice(0,10)` 는 쓰지 않는다 — 세계표준시라 한국 오전 9시 전에는 하루 전 날짜가 된다.
  - DB(SQL)에서 날짜를 만들 때는 `(now() at time zone 'Asia/Seoul')::date`.
  - 시험·검증(Playwright)도 `timezoneId:'Asia/Seoul'` 로 연다.
- 사용자에게는 쉬운 한국어로 설명한다 (비개발자도 알 수 있게).
- 수정이 끝나고 확인되면 묻지 않고 `main` 까지 올린다 (사용자 상시 지시).
- 저장소가 공개이므로 비밀번호·직원 개인정보·라이선스 코드는 어떤 파일에도 적지 않는다.
- 버전: `index.html` 의 `APP_VER` 를 1 올리고, `user_manual.html` 의 "최종 갱신"·"최근 바뀐 점" 표에 한 줄 추가.
  DB 를 바꾸면 `sql_vNNN_*.sql` 파일도 남긴다.

## "시뮬레이션 해봐" 라고 하면

`sim/README.md` 의 순서대로 **ZZ 시험 제번**을 운영 DB 에 실제로 넣어 전 과정을 돌려 보고, 끝나면 완전히 지운다.
(사용자가 이 방식을 승인해 둠 — ZZ 로 시작하는 시험 제번 범위에서만. 다른 제번 자료는 절대 건드리지 않는다.)

요약:

1. 로그인 아이디·비밀번호는 사용자에게서 받아 환경변수(`SIM_ID`, `SIM_PW`)로만 쓴다.
2. `python3 -m http.server 8765` 로 저장소를 띄우고 `node sim/01_…js` 부터 번호 순서대로 실행.
3. 단계마다 저장 → 다시 읽기 값, 서버 오류(4xx), 화면 오류, 확인창을 본다.
4. `node sim/99_cleanup.js` 로 시험 제번을 지우고, SQL 로 모든 표에 `ZZ26SIM` 잔여가 0 인지 확인한다.
5. 찾은 오류는 고쳐서 올리고, 단계별 결과표로 보고한다.
