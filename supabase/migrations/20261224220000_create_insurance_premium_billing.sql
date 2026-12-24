-- PRI Insurance: premium receivables and payment ledger.
create table public.insurance_premium_receivables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  policy_id uuid not null,
  receivable_number text not null,
  period_start date,
  period_end date,
  due_date date not null,
  amount_due numeric(14,2) not null check (amount_due > 0),
  currency_code char(3) not null default 'USD',
  status text not null default 'open' check (status in ('open','cancelled')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint insurance_premium_receivables_org_number_unique unique (organization_id, receivable_number),
  constraint insurance_premium_receivables_org_id_unique unique (organization_id, id),
  constraint insurance_premium_receivables_policy_fk foreign key (organization_id, policy_id)
    references public.policies(organization_id,id),
  constraint insurance_premium_receivables_period_check check (
    period_start is null or period_end is null or period_end >= period_start
  ),
  constraint insurance_premium_receivables_number_length check (
    length(trim(receivable_number)) between 2 and 80
  )
);

create table public.insurance_premium_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  receivable_id uuid not null,
  payment_number text not null,
  payment_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('cash','bank_transfer','card','check','other')),
  reference_number text,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint insurance_premium_payments_org_number_unique unique (organization_id,payment_number),
  constraint insurance_premium_payments_receivable_fk foreign key (organization_id,receivable_id)
    references public.insurance_premium_receivables(organization_id,id) on delete cascade,
  constraint insurance_premium_payments_number_length check (length(trim(payment_number)) between 2 and 80)
);

create index insurance_premium_receivables_org_due_idx
  on public.insurance_premium_receivables(organization_id,due_date,status);
create index insurance_premium_receivables_org_policy_idx
  on public.insurance_premium_receivables(organization_id,policy_id);
create index insurance_premium_payments_org_receivable_idx
  on public.insurance_premium_payments(organization_id,receivable_id,payment_date desc);

alter table public.insurance_premium_receivables enable row level security;
alter table public.insurance_premium_payments enable row level security;
revoke all on public.insurance_premium_receivables from anon, authenticated;
revoke all on public.insurance_premium_payments from anon, authenticated;
grant select,insert,update,delete on public.insurance_premium_receivables to authenticated;
grant select,insert,update,delete on public.insurance_premium_payments to authenticated;

create policy premium_receivables_select_member on public.insurance_premium_receivables
for select to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager','analyst','employee']));
create policy premium_receivables_insert_operator on public.insurance_premium_receivables
for insert to authenticated
with check (public.has_insurance_role(organization_id,array['owner','manager','employee']));
create policy premium_receivables_update_operator on public.insurance_premium_receivables
for update to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager','employee']))
with check (public.has_insurance_role(organization_id,array['owner','manager','employee']));
create policy premium_receivables_delete_admin on public.insurance_premium_receivables
for delete to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager']));

create policy premium_payments_select_member on public.insurance_premium_payments
for select to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager','analyst','employee']));
create policy premium_payments_insert_operator on public.insurance_premium_payments
for insert to authenticated
with check (public.has_insurance_role(organization_id,array['owner','manager','employee']));
create policy premium_payments_update_admin on public.insurance_premium_payments
for update to authenticated
using (public.has_insurance_role(organization_id,array['owner','manager']))
with check (public.has_insurance_role(organization_id,array['owner','manager']));
create policy premium_payments_delete_owner on public.insurance_premium_payments
for delete to authenticated
using (public.has_insurance_role(organization_id,array['owner']));

create trigger audit_insurance_premium_receivables
after insert or update or delete on public.insurance_premium_receivables
for each row execute function public.capture_insurance_audit_log();
create trigger audit_insurance_premium_payments
after insert or update or delete on public.insurance_premium_payments
for each row execute function public.capture_insurance_audit_log();
