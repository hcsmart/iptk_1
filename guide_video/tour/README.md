# 메뉴 소개 영상 만들기 (1280×720)

인트로와 본영상을 **따로** 만들고, 본영상은 **장면(메뉴)마다 따로** 찍어 이어 붙인다. 한 곳만 고쳐 다시 만들 수 있다.
영상 파일·녹음·촬영 그림은 저장소에 올리지 않는다 (작업 폴더에서만 만든다).

## 화면에 나오는 자료

- DB 는 **읽기만** 한다 (저장·삭제 요청은 막는다).
- 회사 이름·로고는 `HC Smart`, 업체는 `협력A정밀`, 고객은 `고객사A`, 사람은 `담당A`, 제번은 `26MDA101`, 품명은 `…(TRF)`, 금액은 일정 비율로 바꿔 보여 준다 (`common.js`). 저장소·DB 는 그대로다.
- 로그인 아이디·비밀번호는 환경변수 `MES_USER`, `MES_PW` 로만 넘긴다. 예시로 쓸 제번은 `TOUR_JOB`(실제 제번 앞부분)로 넘긴다.

## 고치는 곳

| 고칠 것 | 파일 | 다시 만들기 |
|---|---|---|
| 본영상 나레이션 글 | `main/script.json` | `python narr.py main/script.json main` → `node rec.js <장면>` → `python asm.py <장면>` |
| 본영상 마우스 동작 | `main/scenes.js` (장면 id 별) | `node rec.js <장면>` → `python asm.py <장면>` |
| 인트로 나레이션 글 | `intro/script.json` | `python narr.py intro/script.json intro` → `python intro/build.py` |
| 인트로 끝 화면 글자·글자 띠 | `intro/build.py` 의 `CARD`·`CHAIN` | `python intro/build.py` |

- 촬영 전에 저장소 폴더에서 `python3 -m http.server 8765` 를 띄운다.
- 나레이션 녹음(`narr.py`)은 영상 작업 저장소의 성우 도구를 쓴다. 녹음 뒤에는 겹침·빠짐 검사를 한다.
- 인트로는 기존 금형 인트로 영상(아나운서 있음)을 그대로 쓰고 아래 자막만 새로 적으며 (`FULL=False` 면 왼쪽 아나운서 자리를 잘라 냄), 배경 음악은 기존 소리에서 목소리를 떼어 낸 것을 쓴다.
- 3D 화면 장면(`K:4`)은 4배 느리게 찍어 4배속으로 조립한다.
- 위쪽 메뉴에서 항목으로 갈 때는 **먼저 아래로 내린 뒤 옆으로** 간다 (대각선으로 가면 옆 메뉴가 펼쳐진다).

## 3D 공장 보기 자세히 (`f3d/`)

- `node mkdwg.js` 로 임의 예시 도면(`sample_dwg.pdf`)을 만든 뒤 `node rec3d.js` 로 14장면을 이어서 찍는다 (환경변수 `F3D_JOB` = 공장에서 눌러 볼 실제 제번 앞부분).
  부품 3D 장면만 다시 찍으려면 `node rec3d.js s9 s10`. 조립은 `TOUR_DIR=f3d python asm.py`.
- 부품 3D 화면의 도면은 실제 도면 대신 예시 도면을 보여 준다 (촬영 때만, 저장소·DB 는 그대로).
- 본영상에는 3D 공장 한 장면(m14) 자리에 이 14장면을 넣는다.

## 자세히 판 (det/)

메뉴마다 실제 조작(창 열기 · 오른쪽 단추 · 엑셀/도면 끌어다 놓기)까지 보여 주는 30장면짜리 본영상이다. 저장 단추는 누르지 않는다.

1. 예시 파일 만들기: `python3 mkxl.py` (엑셀 2개) · `node mkdwg2.js` (예시 도면 PDF 4개, 하나는 X 표시) → `sample/`
2. 녹음: `python narr.py <절대경로>/det/script.json <절대경로>/det` — 목소리 실행 환경의 python 으로, 경로는 절대경로로 준다
3. 촬영: `TOUR_DIR=det node rec.js [장면 id …]` · 조립: `TOUR_DIR=det python3 asm.py [장면 id …]`
4. 3D 공장 보기(f3d) 조각을 d28 뒤에 끼워 한 개로 잇는다 (`ffmpeg -f concat … -c copy`)

장면 동작은 `det/scenes.js`, 대본은 `det/script.json`. 한 장면만 고치면 그 id 만 다시 찍고 조립한다.

## 새 인트로 (모델 없음) — `intro3/`

- 기존 금형 인트로 영상에서 왼쪽 인물과 옛 글자를 잘라내고, 새 대본(`intro3/script.json`)을 입힌다. 끝 화면 글자는 `intro3/build.py` 의 `CARD`.
- 순서: `narr.py intro3/script.json intro3` → `python3 intro3/build.py` → `intro3/인트로.mp4`.
- 듣기 지적으로 고친 읽는 법은 `narr.py` 의 `SAY` 끝에 있다 (작업단가 → 된소리, 「보고 때, 쓰기」 띄어 읽기).
