-- Pin search_path on helper functions (Supabase security advisor 0011).
alter function app.current_tenant() set search_path = '';
alter function app.touch_updated_at() set search_path = '';
alter function app.next_counter(text) set search_path = '';
