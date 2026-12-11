-- Perf hardening found by the Supabase advisor (12 Des 2026).
-- 1) Index every foreign key used in joins/cascades.
create index if not exists agent_runs_job_id_idx            on public.agent_runs (job_id);
create index if not exists approvals_tenant_item_idx        on public.approvals (tenant_id, content_item_id);
create index if not exists approvals_approver_idx           on public.approvals (approver);
create index if not exists assets_content_item_id_idx       on public.assets (content_item_id);
create index if not exists content_items_signal_id_idx      on public.content_items (signal_id);
create index if not exists content_items_approved_by_idx    on public.content_items (approved_by);
create index if not exists kb_documents_created_by_idx      on public.kb_documents (created_by);
create index if not exists publications_channel_id_idx      on public.publications (channel_id);
create index if not exists publications_content_item_id_idx on public.publications (content_item_id);

-- 2) Evaluate auth.uid() once per statement, not once per row.
drop policy if exists approvals_write on public.approvals;
create policy approvals_write on public.approvals for insert to authenticated
  with check (app.has_role(tenant_id, array['owner','admin','approver']) and approver = (select auth.uid()));

-- 3) One permissive SELECT policy on memberships (the admin policy no longer also covers SELECT).
drop policy if exists memberships_admin_write on public.memberships;
create policy memberships_admin_insert on public.memberships for insert to authenticated
  with check (app.has_role(tenant_id, array['owner','admin']));
create policy memberships_admin_update on public.memberships for update to authenticated
  using (app.has_role(tenant_id, array['owner','admin'])) with check (app.has_role(tenant_id, array['owner','admin']));
create policy memberships_admin_delete on public.memberships for delete to authenticated
  using (app.has_role(tenant_id, array['owner','admin']));
