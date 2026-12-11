-- PART 2: functions (run after Part 1)

-- Book 1-6 seats in one group booking. All seats or none.
create or replace function public.book_tickets(
  p_names text[], p_rows int[], p_cols int[]
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  n      int := coalesce(array_length(p_names, 1), 0);
  new_id text;
  i      int;
  f      numeric;
begin
  if n < 1 or n > 6
     or n <> coalesce(array_length(p_rows, 1), 0)
     or n <> coalesce(array_length(p_cols, 1), 0) then
    raise exception 'Invalid booking request';
  end if;

  new_id := 'FB' || nextval('public.booking_seq');

  for i in 1..n loop
    f := case when p_rows[i] < 2 then 15000 else 8000 end;
    begin
      insert into tickets (booking_id, name, seat_row, seat_col, fare)
      values (new_id, trim(p_names[i]), p_rows[i], p_cols[i], f);
    exception when unique_violation then
      raise exception 'Seat % is already booked',
        (p_rows[i] + 1) || chr(65 + p_cols[i]);
    end;
  end loop;

  return (select jsonb_agg(to_jsonb(t) order by t.id)
          from tickets t where t.booking_id = new_id);
end $$;

-- Cancel one ticket: 20% fee, 80% refund (same as your C++ code)
create or replace function public.cancel_ticket(p_ticket_id bigint)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare t tickets%rowtype;
begin
  delete from tickets where id = p_ticket_id returning * into t;
  if not found then
    raise exception 'Ticket not found';
  end if;
  return jsonb_build_object(
    'name', t.name, 'booking_id', t.booking_id,
    'row', t.seat_row, 'col', t.seat_col, 'fare', t.fare,
    'fee', round(t.fare * 0.20, 2),
    'refund', round(t.fare * 0.80, 2));
end $$;

-- Demo helper: wipe everything and restore the two sample tickets
create or replace function public.reset_demo()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from tickets where true;
  perform setval('public.booking_seq', 1001, false);
  insert into tickets (booking_id, name, seat_row, seat_col, fare) values
    ('FB0001', 'Ahmed Khan', 0, 1, 15000),
    ('FB0002', 'Bilal Shah', 2, 3, 8000);
end $$;

grant execute on function public.book_tickets(text[], int[], int[]) to anon, authenticated;
grant execute on function public.cancel_ticket(bigint) to anon, authenticated;
grant execute on function public.reset_demo() to anon, authenticated;