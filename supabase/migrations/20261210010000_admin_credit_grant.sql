-- Credits given by hand by the team (tests by the founder, a goodwill gesture to a customer).
-- Written only by the database owner (SQL editor / CLI): no role of the app can insert them.
alter type public.credit_reason add value if not exists 'admin_grant';

alter table public.credit_ledger drop constraint credit_ledger_sign_matches_reason;
alter table public.credit_ledger add constraint credit_ledger_sign_matches_reason check (
  (reason = 'job' and delta < 0)
  or (reason::text in ('signup_bonus', 'purchase', 'refund', 'admin_grant') and delta > 0)
);
