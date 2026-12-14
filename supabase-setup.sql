-- Team-Pool: Tabellen, Zugriffsschutz und Startdaten
-- In Supabase unter "SQL Editor" einfügen und auf "Run" klicken.

create table if not exists fahrzeuge (
  id text primary key default gen_random_uuid()::text,
  kennz text not null,
  kurz text default '',
  intern text default '',
  kraft text default '',
  tags text[] default '{}',
  hu date,
  hu_erledigt date,
  updated_at timestamptz default now()
);

create table if not exists geraete (
  id text primary key default gen_random_uuid()::text,
  art text not null check (art in ('box','werkzeug')),
  name text not null,
  info text default '',
  status text not null default 'frei' check (status in ('frei','weg')),
  projekt text,
  person text,
  seit date,
  zuletzt text,
  updated_at timestamptz default now()
);

-- Zugriff über die App erlauben
grant select, insert, update, delete on fahrzeuge, geraete to authenticated;

-- Nur angemeldete Team-Nutzer dürfen lesen und schreiben
alter table fahrzeuge enable row level security;
alter table geraete enable row level security;
create policy "team fahrzeuge" on fahrzeuge for all to authenticated using (true) with check (true);
create policy "team geraete" on geraete for all to authenticated using (true) with check (true);

-- Live-Aktualisierung auf allen Handys
alter publication supabase_realtime add table fahrzeuge, geraete;

-- Startdaten aus den Screenshots
insert into fahrzeuge (kennz, kurz, intern, kraft, tags, hu) values
 ('S-OZ-4551E','L910','L910-622','Elektro','{Transporter,Winter}','2026-04-01'),
 ('BB-QH-296E','V295','V295-888','Elektro','{Winter}','2026-04-01'),
 ('BB-OR-4610','W247','W247-1572','Diesel','{Winter}','2026-08-28'),
 ('BB-OR-4610','C253','C253-3681','Super','{Transporter,Winter}','2026-08-28'),
 ('BB-QZ-182E','X254','X254-2201','Elektro','{}','2026-11-01');

insert into geraete (art, name, info, status, projekt, person, seit, zuletzt) values
 ('box','Breakoutbox 2','Stecker 2 Reihen + Flexray','frei',null,null,null,'Luca Miller'),
 ('box','Breakoutbox 3','','weg','Test26','Merle Pistorius','2026-03-16',null),
 ('box','Breakoutbox 4','','weg','GCSP','Maik Schaefer','2026-03-13',null);
