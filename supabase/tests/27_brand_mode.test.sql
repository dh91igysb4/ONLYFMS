-- 계정별 로고 표시 방식: brand_mode 컬럼과 set_brand_mode RPC
begin;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@example.com');

select is(
  (select brand_mode from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'all', 'default: new profile is all');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok($$select public.set_brand_mode('hidden')$$, 'set_brand_mode: valid value succeeds');
select throws_ok($$select public.set_brand_mode('logo')$$, 'P0001', 'appearance_invalid',
  'set_brand_mode: unknown value is rejected');
select throws_ok($$select public.set_brand_mode(null)$$, 'P0001', 'appearance_invalid',
  'set_brand_mode: null is rejected');
select throws_ok($$update public.profiles set brand_mode = 'jaewon' where id = auth.uid()$$, '42501', null,
  'direct UPDATE of brand_mode is denied');
select is((select brand_mode from public.my_profile()), 'hidden', 'my_profile returns brand_mode');

set local request.jwt.claims = '';
select throws_ok($$select public.set_brand_mode('all')$$, 'P0001', 'forbidden',
  'set_brand_mode: no uid is forbidden');

reset role;
select is(
  (select brand_mode from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'hidden', 'set_brand_mode: A row updated');
select is(
  (select brand_mode from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'),
  'all', 'set_brand_mode: B row untouched');

select * from finish();
rollback;
