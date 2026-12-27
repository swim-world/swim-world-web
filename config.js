/* ═══════════════════════════════════════════════════════════════════
   어푸어푸 풀장 — 앱 설정 (이 파일 하나만 고치면 됩니다)
   ──────────────────────────────────────────────────────────────────
   1) APP_NAME         : 상단에 보이는 앱 이름. 원하는 이름으로 바꾸세요.
   2) SUPABASE_URL     : 비워 두면 "로컬 데모 모드"로 동작합니다.
   3) SUPABASE_ANON_KEY: Supabase 프로젝트의 anon(public) 키.
   두 값을 모두 채우면 자동으로 Supabase Realtime + DB 모드로 전환돼요.
   (자세한 방법은 DEPLOY.md 참고 — 무료 티어로 충분합니다.)
   ═══════════════════════════════════════════════════════════════════ */
window.SWIM_CONFIG = {
  APP_NAME: '어푸어푸 풀장',

  // 예: 'https://abcdefghijkl.supabase.co'  (https:// 로 시작해야 해요)
  SUPABASE_URL: 'https://alpjyplzxifexksmwhqy.supabase.co',

  // 예: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' (anon public key)
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFscGp5cGx6eGlmZXhrc213aHF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzNjY4NTAsImV4cCI6MjExMzk0Mjg1MH0.DhdMk8UFDTQWKzak1FLKa9guBjZjvYdcMzLc_Hz6Bac',

  // 오픈월드 Realtime 채널 이름 (여러 방을 따로 쓰고 싶을 때 바꿔요)
  WORLD_CHANNEL: 'apool-world'
};
