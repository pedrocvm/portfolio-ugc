alter table public.opportunity
  add column if not exists studio_enabled boolean not null default false;

-- Preserve any opportunity already registered with the studio's fields.
update public.opportunity
   set studio_enabled = true
 where first_contact_on is not null
    or outreach_channel <> ''
    or workspace_notes <> ''
    or source in ('outbound', 'inbound', 'platform');
