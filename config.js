// Supabase 연결 정보 (블로그 전용 프로젝트). 둘 다 "공개돼도 되는 값"이다 (publishable key).
// 글쓰기 서버 함수는 링크의 비밀 코드(#k=)로만 열린다. 비밀 코드·service_role·Gemini 키는 절대 여기에 넣지 않는다.
window.BLOG_CONFIG = {
  SUPABASE_URL: 'https://naownlpqpqeaywgsfvrd.supabase.co',
  SUPABASE_KEY: 'sb_publishable_jFVp6sSXS4x_I4xvXenN8Q_3ZD04hzQ',
};
