-- Auto-edit (docs/features/06-auto-cut.md): the cuts and effects chosen for a project. Additive only.
-- Written by the server (service_role) after an ownership check, read by the owner through RLS.

alter table public.projects
  add column edit_plan jsonb;

alter table public.projects
  add constraint projects_edit_plan_shape check (
    edit_plan is null
    or (jsonb_typeof(edit_plan) = 'object' and pg_column_size(edit_plan) <= 262144)
  );
