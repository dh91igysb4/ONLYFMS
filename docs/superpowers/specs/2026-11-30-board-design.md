# 게시판 설계

- 작성일: 2026-11-30
- 상태: 검토 대기
- 범위: 승인 사용자가 제목·본문 글을 쓰고 읽는 자유게시판(탭 "게시판"). 말머리, 추천, 관리자 공지 고정, 작성자 수정, 탭의 새 글 표시.
- 선행 문서: [플랫폼 설계](2026-10-31-onlyfms-platform-design.md), [제안 게시판 설계](2026-11-23-suggestion-board-design.md). 승인 사용자, 한국어·모바일·테마 토큰, 게임별 분기 금지, "읽기는 RLS·쓰기는 RPC", soft delete 규칙은 그대로 따른다.

표기: **(결정)** 은 사용자가 대화에서 정한 것, **(제안)** 은 작성자가 채운 기본값이라 바꿔도 된다.

## 1. 왜 만드는가

지금 사이트 안에서 글을 남길 곳은 게임 개선만 올리는 "제안"과, 데일리를 끝낸 사람끼리만 보이는 채팅뿐이다. 잡담·질문·자랑처럼 게임과 직접 상관없는 이야기를 남기고 나중에 다시 찾아볼 곳이 없다.

## 2. 목표 · 비목표

목표
1. 승인 사용자는 말머리를 고르고 제목·본문으로 글을 쓴다. 목록 → 글 보기 형태의 자유게시판이다. **(결정)**
2. 말머리로 목록을 거른다. 말머리는 잡담·질문·자랑·정보 넷 **(제안)**. **(결정: 말머리 기능)**
3. 글에 추천 하나를 누르고, 목록을 최신순·추천순으로 본다. **(결정)**
4. 관리자는 글을 공지로 고정한다. 공지는 어느 말머리를 골라도 목록 맨 위에 "공지"로 뜬다. **(결정)**
5. 작성자는 자기 글을 고친다(고친 글에는 "수정됨"). 작성자와 관리자는 글을 지운다. **(결정)**
6. 마지막으로 목록을 본 뒤 남이 쓴 새 글이 있으면 주 메뉴 "게시판" 탭에 점이 붙는다. 기기를 바꿔도 같다(DB에 둔다). **(결정)**
7. 탭은 주 메뉴 "대회"와 "제안" 사이: 홈·게임·대전·멀티·순위·대회·**게시판**·제안. **(결정)**

비목표 (첫 버전 범위 밖, 다음 단계에서 따로)
- 댓글, 사진 첨부, 실시간 갱신(Realtime), 검색, 알림, 홈 블록, 신고.

## 3. 데이터 모델 (새 마이그레이션 하나, `board`)

### board_posts

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK profiles on delete set null | 작성자(탈퇴 시 null, "알 수 없음") |
| category | text not null | `chat`·`question`·`brag`·`info` (check 제약) |
| title | text null | 앞뒤 공백 제거 후 1~60자 **(제안)**. 지우면 null |
| body | text null | 앞뒤 공백 제거 후 1~20,000자 **(결정, 처음 5,000자에서 늘림 `20261130073040_board_body_20000`)**. 지우면 null |
| created_at | timestamptz | |
| edited_at | timestamptz null | 마지막으로 고친 시각 |
| pinned_at | timestamptz null | 공지로 고정한 시각(관리자) |
| deleted_at | timestamptz null | soft delete. 지울 때 title·body를 null로, 공지도 푼다 |

- 제약: 지우지 않은 글은 title·body가 있어야 한다. 길이 제약은 DB에도 둔다.
- 인덱스: `(created_at desc)`, `(category, created_at desc)`, `(user_id, created_at)`(하루 제한).

### board_likes

`(post_id, user_id)` PK, `created_at`. 추천 하나.

### board_reads

`user_id` PK FK profiles on delete cascade, `seen_at`. 마지막으로 목록을 본 시각(새 글 표시용).

### 권한

- 표 select RLS: `board_posts`·`board_likes`는 `is_approved()`, `board_reads`는 본인 행만. insert/update/delete 정책 없음 = 브라우저 직접 쓰기 불가.
- 쓰기는 RPC로만(모두 `security definer`, 승인 사용자 아니면 `forbidden`, 오류는 `P0001` + 코드):
  - `board_list(p_category, p_sort 'new'|'likes', p_offset, p_limit≤50)` → 지우지 않은 글의 `id, category, title, handle, created_at, edited_at, pinned, likes, liked, mine`. 공지를 먼저(고정한 순서 최신부터), 그다음 정렬. 말머리를 골라도 공지는 함께 온다. 본문은 주지 않는다.
  - `board_get(p_id)` → 위 값 + `body`. 없거나 지운 글은 `not_found`.
  - `board_post(p_category, p_title, p_body)` → 새 글 id. `invalid_category`·`invalid_title`·`invalid_body`, 같은 사람 최근 24시간 20개(지운 글도 센다, `too_many`) **(제안)**. 동시 요청은 사용자별 advisory lock으로 줄 세운다.
  - `board_update(p_id, p_category, p_title, p_body)` → 본인만(관리자도 남의 글은 못 고친다). `edited_at = now()`.
  - `board_delete(p_id)` → 본인 또는 관리자. 이미 지운 글은 조용히 성공.
  - `board_like(p_id, p_on)` → 새 추천 수. 멱등. 자기 글에도 누를 수 있다 **(제안)**.
  - `board_pin(p_id, p_on)` → 관리자만.
  - `board_seen()` → 지난 `seen_at`(처음이면 null)을 돌려주고 지금 시각으로 바꾼다. 목록 화면이 부른다.
  - `board_has_new()` → 지난 `seen_at` 뒤에 남이 쓴(지우지 않은) 글이 있으면 true. 목록을 한 번도 안 본 사람은 남의 글이 하나라도 있으면 true.

## 4. 화면 (`src/platform/board/`)

라우트 **(제안)**: `/board` 목록, `/board/new` 글쓰기, `/board/:id` 글 보기, `/board/:id/edit` 고치기.

```
[전체] [잡담] [질문] [자랑] [정보]                    최신 | 추천순
                                                      [글쓰기]
공지   이번 주 대회 일정                     sugga · 11/30   ▲ 3
잡담   오늘 낚시 대박 났다 [새]               kane · 14:02   ▲ 1
질문   레이싱 드리프트 어떻게 해요?  (수정됨)  boss · 11/29   ▲ 0
                       [더 보기]
```

- 목록: 말머리 칩(주소 `?c=`에 남겨 뒤로 가기에도 유지), 정렬 구분 버튼, 30개씩 "더 보기". 줄을 누르면 글 보기. 오늘 쓴 글은 시각, 그 전은 월/일(KST). 지난 `seen_at` 뒤에 남이 쓴 글에는 "새" 표시. 목록을 열 때 `board_seen()`을 부른다.
- 글 보기: 말머리·제목·작성자·시각(수정됨)·본문(글자 그대로, 줄바꿈 유지, `http(s)://` 주소는 새 창 링크) · 추천 버튼. 본인: 고치기·삭제, 관리자: 공지 고정/해제·삭제. 삭제는 한 번 더 눌러 확인.
- 문단 제목·목차(나무위키식, `sections.ts`): 저장은 글자 그대로이고 글 보기만 해석한다. 한 줄 전체가 `= 제목 =` ~ `====== 제목 ======`(양쪽 `=` 수 같음, 제목 앞뒤 빈칸)이면 문단 제목, 번호는 쓴 제목끼리의 포함 관계로 매긴다(`==`만 써도 1, 2, 3). 첫 문단 제목 앞에 목차가 저절로 들어가고, 한 줄 `[목차]`(`[toc]`)가 있으면 그 자리에만 둔다. 목차 항목을 누르면 그 문단으로, 문단 번호를 누르면 목차로 스크롤한다(주소는 바꾸지 않음). 글쓰기에는 "문단 제목 넣기" 버튼과 문법 안내.
- 표·굵게(나무위키식, `sections.ts`·`format.ts` `splitBold`) **(결정: 가이드북 같은 표 많은 글을 옮기려고)**: `||`로 시작하고 `||`로 끝나는 줄이 표의 한 줄, 칸은 `||`로 나눈다. 이어진 줄이 한 표이고(빈 줄·다른 줄이 오면 끝), 두 줄 이상이면 첫 줄이 머리줄이다. 칸 앞의 빈 `||`(`||||칸||`)는 그 칸을 옆으로 늘리고, 빈 칸은 `|| ||`. 한 줄 안의 `'''글자'''`는 굵게(본문·표 칸). HTML로 해석하지 않고 React 요소로만 그린다. 좁은 화면에서는 표만 옆으로 민다(`.board-table-wrap`). 글쓰기에 "표 넣기" 버튼(머리줄 + 한 줄짜리 2칸 표).
- 글쓰기·고치기: 말머리 select, 제목(60자), 본문(20,000자, 글자 수 표시), 올리기/저장. 성공하면 그 글 보기로.
- 탭 점: `Layout`이 경로가 바뀔 때 `board_has_new()`를 읽어 "게시판" 링크에 점(접근 이름 "새 글")을 붙인다. `/board` 아래에 있는 동안은 부르지 않고 점도 숨긴다. 실패하면 조용히 이전 값을 둔다.
- 말머리 목록의 원본은 `src/platform/board/categories.ts`이고, DB check 제약과 같은지 `categories.test.ts`가 마이그레이션을 읽어 비교한다.

## 5. 테스트

- DB(`supabase/tests/28_board.test.sql`): 미승인 차단, 길이·말머리 검사, 하루 20개(지운 글 포함), 본인만 수정, 본인·관리자 삭제와 soft delete, 지운 글 목록·조회 제외, 추천 멱등·수, 공지 순서·관리자만, 말머리 필터에 공지 포함, 정렬·쪽 나누기, `board_seen`·`board_has_new`(내 글 제외, 지운 글 제외), 표 직접 쓰기 불가, `board_reads` 남의 행 안 보임.
- 화면(vitest): 목록·필터·정렬·더 보기·새 표시, 글 보기(본문 텍스트·링크·권한별 버튼·추천·삭제 확인·공지), 글쓰기·고치기(검사·오류 문구), Layout 탭 순서와 점.

## 6. 배포

1. 마이그레이션 push(`docs/deploy-checklist.md` 순서, dry-run 먼저).
2. Vercel 배포(머지). Edge Function 재배포 없음.
