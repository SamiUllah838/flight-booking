-- PART 1: tables, security, sample data

create table if not exists public.tickets (
  id          bigint generated always as identity primary key,
  booking_id  text not null,
  name        text not null check (length(trim(name)) > 0),
  seat_row    int  not null check (seat_row between 0 and 9),
  seat_col    int  not null check (seat_col between 0 and 5),
  fare        numeric(10,2) not null,
  created_at  timestamptz not null default now(),
  unique (seat_row, seat_col)   -- the database itself blocks double booking
);

-- Booking IDs: FB1001, FB1002, ...
create sequence if not exists public.booking_seq start 1001;

-- Security: visitors can only READ the table.
-- All changes go through the functions in Part 2.
alter table public.tickets enable row level security;

drop policy if exists "anyone can read tickets" on public.tickets;
create policy "anyone can read tickets"
  on public.tickets for select
  to anon, authenticated
  using (true);

-- Same sample seats as your C++ main()
insert into public.tickets (booking_id, name, seat_row, seat_col, fare) values
  ('FB0001', 'Ahmed Khan', 0, 1, 15000),
  ('FB0002', 'Bilal Shah', 2, 3, 8000)
on conflict (seat_row, seat_col) do nothing;