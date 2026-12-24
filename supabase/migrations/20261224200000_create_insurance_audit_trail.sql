-- Immutable, organization-scoped audit trail for PRI Insurance.
-- The trigger writes metadata only (never field values or document contents).

create or replace function public.capture_insurance_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_org uuid;
  v_entity_id uuid;
  v_new jsonb := '{}'::jsonb;
  v_old jsonb := '{}'::jsonb;
  v_row jsonb;
  v_changed_fields jsonb := '[]'::jsonb;
begin
  v_actor := (select auth.uid());

  if tg_op <> 'DELETE' then
    v_new := to_jsonb(new);
  end if;
  if tg_op <> 'INSERT' then
    v_old := to_jsonb(old);
  end if;

  v_row := case when tg_op = 'DELETE' then v_old else v_new end;

  v_org := nullif(v_row ->> 'organization_id', '')::uuid;
  if v_org is null and tg_table_name = 'organizations' then
    v_org := nullif(v_row ->> 'id', '')::uuid;
  end if;

  if v_org is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- Authenticated writes must come from an active member of this organization.
  -- Service/database-originated writes may have no auth.uid() and remain attributable as system activity.
  if v_actor is not null and not exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = v_org
      and m.user_id = v_actor
      and m.status = 'active'
  ) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  v_entity_id := nullif(v_row ->> 'id', '')::uuid;

  if tg_op = 'INSERT' then
    select coalesce(jsonb_agg(k), '[]'::jsonb)
      into v_changed_fields
    from jsonb_object_keys(v_new) as fields(k)
    where k not in ('created_at', 'updated_at');
  elsif tg_op = 'DELETE' then
    select coalesce(jsonb_agg(k), '[]'::jsonb)
      into v_changed_fields
    from jsonb_object_keys(v_old) as fields(k)
    where k not in ('created_at', 'updated_at');
  else
    select coalesce(jsonb_agg(n.key), '[]'::jsonb)
      into v_changed_fields
    from jsonb_each(v_new) n
    join jsonb_each(v_old) o on o.key = n.key
    where n.value is distinct from o.value
      and n.key not in ('created_at', 'updated_at');
    if v_changed_fields = '[]'::jsonb then
      return new;
    end if;
  end if;

  insert into public.audit_logs (
    organization_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    details
  ) values (
    v_org,
    v_actor,
    lower(tg_op),
    tg_table_name,
    v_entity_id,
    jsonb_build_object('changed_fields', v_changed_fields)
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.capture_insurance_audit_log() from public, anon;
grant execute on function public.capture_insurance_audit_log() to authenticated, service_role;

drop trigger if exists audit_organizations on public.organizations;
create trigger audit_organizations after insert or update or delete on public.organizations
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_organization_memberships on public.organization_memberships;
create trigger audit_organization_memberships after insert or update or delete on public.organization_memberships
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_branches on public.branches;
create trigger audit_branches after insert or update or delete on public.branches
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_policyholders on public.policyholders;
create trigger audit_policyholders after insert or update or delete on public.policyholders
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_insurance_products on public.insurance_products;
create trigger audit_insurance_products after insert or update or delete on public.insurance_products
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_policies on public.policies;
create trigger audit_policies after insert or update or delete on public.policies
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_claims on public.claims;
create trigger audit_claims after insert or update or delete on public.claims
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_claim_events on public.claim_events;
create trigger audit_claim_events after insert or update or delete on public.claim_events
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_documents on public.documents;
create trigger audit_documents after insert or update or delete on public.documents
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_insurance_applications on public.insurance_applications;
create trigger audit_insurance_applications after insert or update or delete on public.insurance_applications
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_insurance_assets on public.insurance_assets;
create trigger audit_insurance_assets after insert or update or delete on public.insurance_assets
for each row execute function public.capture_insurance_audit_log();

drop trigger if exists audit_insurance_risk_assessments on public.insurance_risk_assessments;
create trigger audit_insurance_risk_assessments after insert or update or delete on public.insurance_risk_assessments
for each row execute function public.capture_insurance_audit_log();
