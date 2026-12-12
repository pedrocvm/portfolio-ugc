-- Campaigns created from confirmed work can stand on their own.
alter table public.collaboration
  alter column opportunity_id drop not null,
  add column if not exists deliverables_note text not null default '',
  add column if not exists next_step text not null default '';

alter table public.content_board_item
  add column if not exists collaboration_id uuid references public.collaboration(id) on delete set null;

create index if not exists content_board_item_collaboration_idx
  on public.content_board_item (collaboration_id) where collaboration_id is not null;

-- Create or reuse the brand and create the campaign in one user-scoped
-- transaction. The ID is fixed by the form so an interrupted request can retry.
create or replace function public.carolos_create_campaign(
  campaign_id uuid,
  brand_name text,
  campaign_title text,
  campaign_status text,
  compensation text,
  deadline date,
  deliverables text,
  next_action text,
  campaign_notes text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_brand uuid;
  brand_count bigint;
  normalized text := lower(btrim(brand_name));
begin
  if not public.is_carolos_user() then
    raise exception 'Campaign access denied' using errcode = '42501';
  end if;
  if normalized = '' or length(normalized) > 120 or btrim(campaign_title) = '' then
    raise exception 'Invalid campaign' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('carolos-campaign:' || campaign_id::text, 0));
  if exists (select 1 from public.collaboration where id = campaign_id) then
    return campaign_id;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('carolos-brand:' || normalized, 0));
  select count(*), (array_agg(b.id order by b.created_at, b.id))[1]
    into brand_count, target_brand
    from public.brand b
   where lower(btrim(b.name)) = normalized;

  if brand_count > 1 then
    raise exception 'Ambiguous brand' using errcode = 'P0003';
  end if;
  if target_brand is null then
    insert into public.brand (name, normalized_name, source)
      values (btrim(brand_name), normalized, 'manual_campaign')
      returning id into target_brand;
  end if;

  insert into public.collaboration (
    id, brand_id, title, status, compensation_model, deadline_at,
    accepted_at, deliverables_note, next_step, notes
  ) values (
    campaign_id, target_brand, btrim(campaign_title), campaign_status, compensation, deadline,
    now(), deliverables, next_action, campaign_notes
  );
  return campaign_id;
end;
$$;

revoke all on function public.carolos_create_campaign(uuid, text, text, text, text, date, text, text, text)
  from public, anon, authenticated;
grant execute on function public.carolos_create_campaign(uuid, text, text, text, text, date, text, text, text)
  to authenticated;

insert into public.content_pillar (name, position)
values ('UGC Tech Canvas', -1)
on conflict (lower(trim(name))) do nothing;
