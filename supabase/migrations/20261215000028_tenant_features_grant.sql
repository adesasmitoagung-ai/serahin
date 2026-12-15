-- Katalog fitur: Supabase memberi hak penuh ke tabel baru untuk authenticated (dan role lain) secara bawaan.
-- RLS tenant_features sudah menolak tulis karena tidak ada kebijakan tulis; hak tulisnya dicabut juga,
-- supaya yang tersisa hanya baca. Penulisan tetap hanya lewat RPC admin_set_tenant_feature.
-- Idempoten.
revoke all on public.tenant_features from public, anon, authenticated, agent_runtime;
grant select on public.tenant_features to authenticated;
grant select on public.tenant_features to agent_runtime;
