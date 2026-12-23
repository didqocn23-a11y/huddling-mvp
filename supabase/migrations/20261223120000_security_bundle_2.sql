-- 보안 묶음 2 (12/23 개발자 검토): 연결 코드 전체 한도를 10분에 300번 → 50번으로 되돌린다.
-- 접속마다 10번 한도는 IP를 바꾸면 피할 수 있어서, 실제로 막는 것은 전체 한도다.
create or replace function public.connect_elder(p_code text, p_token_hash text, p_client_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.connect_codes%rowtype;
  v_client text := coalesce(p_client_hash, 'unknown');
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'wrong';
  end if;

  if (select count(*) from public.connect_failures f
      where f.client_hash = v_client and f.created_at > now() - interval '10 minutes') >= 10
     or (select count(*) from public.connect_failures f
      where f.created_at > now() - interval '10 minutes') >= 50 then
    return 'busy';
  end if;

  if p_code is null or p_code !~ '^[0-9]{6}$' then
    insert into public.connect_failures (client_hash) values (v_client);
    return 'wrong';
  end if;

  select * into v_row
  from public.connect_codes c
  where c.code = p_code and c.used_at is null
  for update;

  if not found then
    insert into public.connect_failures (client_hash) values (v_client);
    return 'wrong';
  end if;

  if v_row.expires_at <= now() then
    return 'expired';
  end if;

  update public.connect_codes set used_at = now() where id = v_row.id;

  insert into public.elder_devices (operator_id, elder_id, token_hash, last_seen_at)
  values (v_row.operator_id, v_row.elder_id, p_token_hash, now());

  return 'ok';
end;
$$;

