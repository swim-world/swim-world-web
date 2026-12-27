# 🚀 어푸어푸 풀장 — 무료로 배포하고 불특정 다수와 함께 열기

이 폴더(`swim-world-web/`)는 **빌드가 필요 없는 순수 정적 웹앱**이에요.
그대로 GitHub Pages · Vercel · Netlify 어디에 올려도 브라우저에서 바로 열려요.

- **아무 설정도 안 했을 때**: `로컬 데모 모드` — 내 브라우저(localStorage)에만 저장되고, 풀장에는 예시 NPC 6명만 보여요.
- **Supabase 값을 넣으면**: `실시간 모드` — 실제 접속자끼리 같은 풀장에서 같이 헤엄치고 말풍선 채팅을 주고받고, 리뷰·Q&A·기록이 DB에 저장돼요.

걸리는 시간은 처음 한 번 약 10~15분, 모두 **무료 티어**로 충분해요.

---

## 0. 먼저 로컬 데모로 맛보기 (선택)

`swim-world-web/index.html` 파일을 더블클릭하면 크롬/엣지/사파리에서 바로 열려요.
이 상태에서는 Supabase 없이도 8개 기능이 모두 동작합니다.

---

## 1. Supabase 프로젝트 만들기 (데이터베이스 + 실시간 서버)

1. <https://supabase.com> 에서 로그인 → **New project**
2. 프로젝트 이름: 예) `swim-world`, **Region**: `Northeast Asia (Seoul)` 추천
3. **Database Password**는 아무거나 적어 두고 (앱에서는 안 써요) → **Create new project** (1~2분 걸려요)
4. 프로젝트가 열리면 왼쪽 메뉴에서 아래 순서대로 설정해요.

### 1-1. 익명 로그인 켜기 (꼭!)

앱은 이메일·비밀번호 없이 Supabase의 **익명 로그인**으로 접속해요.

- 왼쪽 메뉴 **Authentication** → **Sign In / Providers** (또는 Sign In / Up)
- **Anonymous sign-ins** 항목을 **Enabled**로 켜고 저장

> 이걸 안 켜면 앱이 "로컬 데모 모드"로 자동 전환돼요. (실패해도 앱은 깨지지 않아요!)

### 1-2. 테이블 만들기 (SQL 한 번에 실행)

- 왼쪽 메뉴 **SQL Editor** → **New query**
- 이 폴더의 **`supabase-schema.sql`** 파일 내용을 **전체 복사해서 붙여넣기** → **Run** (성공하면 "Success" 메시지)
- 만들어진 것: `rooms`, `profiles`, `swim_logs`, `pool_reviews`, `item_reviews`, `qna_posts`, `qna_replies`, `qna_votes`, `swim_tips`, `swim_tip_votes`, `market_posts` (총 11개 테이블) + RLS 보안 정책 전부

> 모든 테이블에 **RLS**가 켜져 있어요. 공개 글은 누구나 읽고, 쓰기·수정·삭제는 본인 것만 가능해요.

### 1-3. 주소와 anon 키 복사

- 왼쪽 메뉴 **Project Settings (⚙️)** → **API** (또는 **Data API**)
- **Project URL** 예: `https://abcdefghijkl.supabase.co`
- **anon public** 키 (긴 문자열 `eyJ...`)
- 이 두 개를 복사해 두세요. (anon 키는 브라우저에 들어가는 공개용 키예요. **service_role 키는 절대 넣지 마세요!**)

---

## 2. config.js에 값 넣기

`swim-world-web/config.js` 파일을 메모장/VS Code로 열고:

```js
window.SWIM_CONFIG = {
  APP_NAME: '어푸어푸 풀장',          // ← 앱 이름은 여기서 바꾸면 끝!
  SUPABASE_URL: 'https://abcdefghijkl.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIs...',
  WORLD_CHANNEL: 'apool-world'
};
```

- 두 값이 **모두 채워지면** 자동으로 실시간 모드로 켜져요. (비워 두면 로컬 데모 모드)
- 이제 `index.html`을 다시 열어 보면 상단 칩이 **🌐 실시간 연결됨**으로 바뀌어요.

---

## 3. 인터넷에 올리기 — 셋 중 하나만 고르면 돼요

### 방법 A. GitHub Pages (가장 간단, 무료)

1. <https://github.com> 로그인 → 우측 상단 **+ → New repository**
2. 이름 `swim-world-web` · **Public** · **Create repository**
3. **uploading an existing file** 링크 → `swim-world-web/` 폴더 **안의 내용물 전부**를 끌어다 놓기
   (`index.html`, `config.js`, `pools-data.js`, `css/`, `js/`, `assets/`, `supabase-schema.sql`, `DEPLOY.md`)
   → **Commit changes**
4. 저장소 **Settings → Pages** → **Source: Deploy from a branch** → **Branch: `main` / `/ (root)`** → **Save**
5. 1~2분 뒤 주소가 나와요: `https://<깃허브아이디>.github.io/swim-world-web/`

### 방법 B. Vercel (주소가 깔끔해요, 무료)

1. <https://vercel.com> 로그인 → **Add New… → Project → Import Git Repository** (GitHub 연동)
2. `swim-world-web` 저장소 선택 → Framework Preset: **Other**, Build Command/Output는 비워 두기
   (저장소에 이 폴더만 올렸다면 Root Directory는 그대로 두면 돼요)
3. **Deploy** → `https://swim-world-web-xxxx.vercel.app` 주소 완성!

### 방법 C. Netlify Drop (계정만 있고 파일만 끌어다 놓기)

1. <https://app.netlify.com/drop> 열기
2. `swim-world-web` **폴더 통째로** 끌어다 놓기 → 주소 완성!

### 배포 후 Supabase에 주소 알려 주기 (권장)

- Supabase → **Authentication → URL Configuration**
- **Site URL**을 배포 주소(예: `https://<아이디>.github.io/swim-world-web/`)로 바꾸고 **Save**
- (익명 로그인은 보통 리다이렉트를 안 타지만, 주소를 맞춰 두면 안정적이에요)

---

## 4. 잘 되는지 확인하기

1. 배포한 주소를 휴대폰과 PC에서 각각 열기
2. 둘 다 **🌐 실시간 연결됨**이 보이고, 같은 풀장에서 상대 캐릭터가 움직이면 성공!
3. 말풍선 채팅·이모트(👋❤️🏊🎵💦)를 보내 보면 상대 화면에 바로 뜨고,
   우측 채팅 피드에 이름이 남아요.
4. 리뷰 / 아이템 후기 / Q&A 질문을 하나 등록한 뒤
   Supabase **Table Editor**에서 `pool_reviews` 등 테이블에 행이 들어갔는지 확인!
5. 접속자 수는 우측 상단(모바일은 풀장 위 HUD) **👥 접속 N명**으로 실시간 표시돼요.

---

## 5. 무료 티어 기준 (참고)

| 서비스 | 무료 한도 (2026년 기준, 바뀔 수 있음) | 비고 |
| --- | --- | --- |
| Supabase Free | 프로젝트 2개 · DB 500MB · Realtime 동시 연결 200명 · 익명 사용자 무제한 | 1주일 미사용 시 프로젝트가 잠시 멈춤 → 대시보드에서 Restore |
| GitHub Pages | 100GB/월 · 정적 파일 | 무료 |
| Vercel Hobby | 100GB/월 대역폭 | 무료 |
| Netlify Free | 100GB/월 대역폭 | 무료 |

- 이 앱은 이미지 파일이 없고 코드로만 그리기 때문에 전체 용량이 **약 0.6MB**밖에 안 돼요.
- 실시간 이동/채팅은 DB에 쌓이지 않고 Supabase Realtime 채널로만 흐르기 때문에 용량도 거의 안 늘어요.

---

## 6. 자주 겪는 문제 & 바꾸는 법

| 증상 | 해결 |
| --- | --- |
| 상단이 계속 `🧪 로컬 데모 모드` | `config.js`의 `SUPABASE_URL`(https://…supabase.co 전체)과 `SUPABASE_ANON_KEY`를 다시 확인. 배포 후라면 수정한 `config.js`를 다시 올려야 해요. |
| 채팅에 "Supabase 연결에 실패해…" | ① 익명 로그인을 켰는지 ② `supabase-schema.sql`을 Run 했는지 ③ 인터넷/CDN 차단 여부 확인 |
| `Anonymous sign-ins are disabled` | Authentication → Sign In / Providers → **Anonymous sign-ins** 켜기 |
| `new row violates row-level security policy` | `supabase-schema.sql` 전체를 SQL Editor에서 다시 Run (정책이 안 만들어졌을 때) |
| 앱 이름 바꾸고 싶어요 | `config.js`의 `APP_NAME`만 바꾸면 상단 제목·브라우저 탭 제목이 바뀌어요 |
| 다른 모습으로 꾸미고 싶어요 | 색감은 `css/style.css` 맨 위 `:root` 색 변수, 수영장 그림은 `js/world.js`의 `paintBackground()` |
| 데이터 목록이 안 새로고침돼요 | 리뷰/아이템/Q&A/팁/중고/기록 탭을 옮길 때마다 자동으로 다시 불러와요 (풀장 실시간 이동·채팅은 즉시) |

---

## 7. 폴더 구조

> v3(캐릭터 생성기)부터 `profiles` 테이블에 `avatar jsonb` 컬럼을 씁니다. `supabase-schema.sql`을 다시 Run하면 기존 DB에도 `alter table ... add column if not exists avatar jsonb`가 안전하게 적용돼요. (컬럼이 없어도 앱은 자동으로 예전 방식으로 저장해 동작해요.)

```
swim-world-web/
├── index.html            # 앱 화면 (8개 탭 + 모달)
├── config.js             # ★ APP_NAME / SUPABASE_URL / SUPABASE_ANON_KEY
├── pools-data.js         # 전국 자유수영 794곳 실제 데이터 (window.FSK_POOLS)
├── css/style.css         # 16비트 도트 감성 스타일 + 반응형
├── js/store.js           # 로컬 데모 ↔ Supabase 어댑터
├── js/world.js           # 도트 픽셀 수영장 오픈월드 Canvas 렌더러 (NPC 6명 포함)
├── js/app.js             # 8개 기능 UI 로직
├── js/sprites.js         # 치비 도트 스프라이트 로드 + 수모·수영복·피부·수경 팔레트 스왑
├── assets/img/           # pool-bg.png(320×180 배경맵), spr-*.png(서기·걷기·걸터앉기·수영), hair-front/side-*.png(헤어 레이어), tail-*.png, tube-*.png, icon-*.png
├── assets/fonts/Galmuri11.woff2   # 픽셀 폰트 (SIL OFL 1.1, © quiple)
├── supabase-schema.sql   # DB 테이블 + RLS 정책 (SQL Editor에 붙여넣기)
└── DEPLOY.md             # 이 안내서
```
