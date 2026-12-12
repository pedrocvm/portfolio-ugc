alter table public.opportunity
  add column if not exists outreach_channel text not null default '',
  add column if not exists first_contact_on date,
  add column if not exists workspace_notes text not null default '';

alter table public.collaboration
  add column if not exists production_format text not null default '',
  add column if not exists production_cadence text not null default 'once',
  add column if not exists booked_through text not null default '';

create table if not exists public.studio_task (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '',
  kind text not null default 'task' check (kind in ('task','event')),
  state text not null default 'open' check (state in ('open','doing','done','archived')),
  priority smallint not null default 2 check (priority between 1 and 3),
  due_on date,
  starts_at time,
  collaboration_id uuid references public.collaboration(id) on delete set null,
  source_key text unique,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'event' or due_on is not null)
);

create index if not exists studio_task_day_idx on public.studio_task(kind, state, due_on, starts_at);
create trigger studio_task_touch before update on public.studio_task
  for each row execute function public.touch_updated_at();

create table if not exists public.studio_material (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pitch','script','contract','resource','help')),
  title text not null check (length(btrim(title)) between 1 and 200),
  body text not null default '',
  link_url text not null default '',
  brand_id uuid references public.brand(id) on delete set null,
  collaboration_id uuid references public.collaboration(id) on delete set null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists studio_material_kind_idx on public.studio_material(kind, archived, created_at desc);
create trigger studio_material_touch before update on public.studio_material
  for each row execute function public.touch_updated_at();

alter table public.studio_task enable row level security;
alter table public.studio_material enable row level security;
revoke all on public.studio_task, public.studio_material from anon, public, authenticated;
grant select, insert, update on public.studio_task, public.studio_material to authenticated;
create policy "Workspace tasks" on public.studio_task for all to authenticated
  using ((select public.is_carolos_user())) with check ((select public.is_carolos_user()));
create policy "Workspace materials" on public.studio_material for all to authenticated
  using ((select public.is_carolos_user())) with check ((select public.is_carolos_user()));

create or replace function public.carolos_create_studio_campaign(
  campaign_id uuid, brand_name text, campaign_title text, campaign_status text,
  compensation text, deadline date, deliverables text, next_action text,
  campaign_notes text, production_format text, production_cadence text, booked_through text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_carolos_user() then
    raise exception 'Campaign access denied' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('carolos-campaign:' || campaign_id::text, 0));
  if exists (select 1 from public.collaboration where id = campaign_id) then
    return campaign_id;
  end if;
  perform public.carolos_create_campaign(campaign_id, brand_name, campaign_title, campaign_status,
    compensation, deadline, deliverables, next_action, campaign_notes);
  update public.collaboration c
     set production_format = carolos_create_studio_campaign.production_format,
         production_cadence = carolos_create_studio_campaign.production_cadence,
         booked_through = carolos_create_studio_campaign.booked_through
   where id = campaign_id;
  return campaign_id;
end;
$$;
revoke all on function public.carolos_create_studio_campaign(uuid,text,text,text,text,date,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.carolos_create_studio_campaign(uuid,text,text,text,text,date,text,text,text,text,text,text)
  to authenticated;
