create table public.insurance_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  asset_code text not null,
  asset_name text not null,
  asset_type text not null default 'other' check (asset_type in ('property','vehicle','equipment','inventory','infrastructure','person','other')),
  description text,
  policyholder_id uuid,
  policy_id uuid,
  branch_id uuid,
  location text,
  insured_value numeric(14,2) not null default 0 check (insured_value >= 0),
  currency_code char(3) not null default 'USD',
  status text not null default 'active' check (status in ('active','inactive','retired')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint insurance_assets_org_code_unique unique (organization_id, asset_code),
  constraint insurance_assets_org_id_unique unique (organization_id, id),
  constraint insurance_assets_policyholder_fk foreign key (organization_id, policyholder_id) references public.policyholders(organization_id,id),
  constraint insurance_assets_policy_fk foreign key (organization_id, policy_id) references public.policies(organization_id,id),
  constraint insurance_assets_branch_fk foreign key (organization_id, branch_id) references public.branches(organization_id,id),
  constraint insurance_assets_name_length check (length(trim(asset_name)) between 2 and 180),
  constraint insurance_assets_code_length check (length(trim(asset_code)) between 2 and 60)
);

create table public.insurance_risk_assessments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  asset_id uuid not null,
  assessment_number text not null,
  risk_category text not null check (risk_category in ('operational','financial','physical','natural','cyber','legal','third_party','other')),
  hazard_description text not null,
  likelihood integer not null check (likelihood between 1 and 5),
  impact integer not null check (impact between 1 and 5),
  risk_score integer generated always as (likelihood * impact) stored,
  risk_level text generated always as (
    case when likelihood * impact >= 20 then 'critical'
         when likelihood * impact >= 12 then 'high'
         when likelihood * impact >= 6 then 'moderate'
         else 'low' end
  ) stored,
  mitigation_plan text,
  owner_user_id uuid references auth.users(id) on delete set null,
  assessment_date date not null default current_date,
  next_review_date date,
  status text not null default 'open' check (status in ('open','mitigating','accepted','closed')),
  notes text,
  assessed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint insurance_risk_assessments_org_number_unique unique (organization_id, assessment_number),
  constraint insurance_risk_assessments_org_id_unique unique (organization_id, id),
  constraint insurance_risk_assessments_asset_fk foreign key (organization_id, asset_id) references public.insurance_assets(organization_id,id) on delete cascade,
  constraint insurance_risk_assessments_hazard_length check (length(trim(hazard_description)) between 3 and 2000)
);

create index insurance_assets_org_status_idx on public.insurance_assets(organization_id,status);
create index insurance_assets_org_policyholder_idx on public.insurance_assets(organization_id,policyholder_id);
create index insurance_risk_org_asset_idx on public.insurance_risk_assessments(organization_id,asset_id);
create index insurance_risk_org_level_status_idx on public.insurance_risk_assessments(organization_id,risk_level,status);

alter table public.insurance_assets enable row level security;
alter table public.insurance_risk_assessments enable row level security;

create policy insurance_assets_select_member on public.insurance_assets for select to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager','analyst','employee']));
create policy insurance_assets_insert_operator on public.insurance_assets for insert to authenticated
with check (public.has_insurance_role(organization_id,array['owner','manager','employee']));
create policy insurance_assets_update_operator on public.insurance_assets for update to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager','employee']))
with check (public.has_insurance_role(organization_id,array['owner','manager','employee']));
create policy insurance_assets_delete_admin on public.insurance_assets for delete to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager']));

create policy insurance_risk_select_member on public.insurance_risk_assessments for select to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager','analyst','employee']));
create policy insurance_risk_insert_operator on public.insurance_risk_assessments for insert to authenticated
with check (public.has_insurance_role(organization_id,array['owner','manager','employee']));
create policy insurance_risk_update_operator on public.insurance_risk_assessments for update to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager','employee']))
with check (public.has_insurance_role(organization_id,array['owner','manager','employee']));
create policy insurance_risk_delete_admin on public.insurance_risk_assessments for delete to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager']));

grant select, insert, update, delete on public.insurance_assets to authenticated;
grant select, insert, update, delete on public.insurance_risk_assessments to authenticated;
revoke all on public.insurance_assets from anon;
revoke all on public.insurance_risk_assessments from anon;