// Supabase 주소와 공개 키. 서버(lib/supabase/server.ts)와 문지기(proxy.ts)가 같이 쓴다.
// 값은 .env.local(배포 시 Vercel 환경 변수)에서만 읽는다. 공개 키라 화면에 보여도 되는 값이다.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
