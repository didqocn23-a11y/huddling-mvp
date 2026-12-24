-- 보안 묶음 3 (12/24): main에 새 연결 길(접속마다 한도, 서버만 부름)이 올라간 뒤 옛 2칸 함수를 지운다.
-- 옛 함수는 anon(로그인 안 한 사람)도 부를 수 있었다. 되돌리는 시험 통과(새 함수만 남고 그대로 돎).
drop function if exists public.connect_elder(text, text);
