-- Kredit posting Instagram lewat API: 2 kredit per posting yang berhasil tayang (keputusan Pak Ade, 16 Des 2026).
--
-- Worker mencatat satu baris agent_runs (agent 'ig_publish', biaya provider 0) setiap kali posting benar-benar tayang.
-- Tarifnya pengaturan platform CREDIT_PER_IG_POST (bawaan 2), bisa diubah super-admin di Pusat Kendali → Kredit.
-- Posting yang gagal tidak dicatat sebagai berhasil, jadi tidak memotong kredit. Aditif dan idempoten.

insert into app.platform_settings(name, label, purpose, value, category) values
  ('CREDIT_PER_IG_POST', 'Kredit per posting Instagram', 'Harga tetap per posting Instagram (foto, reels, carousel, story) yang berhasil tayang lewat API.', '2', 'kredit')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose, category = excluded.category;

create or replace function app.run_credits(p_agent text, p_ok boolean, p_cost_idr numeric,
                                           p_price numeric, p_markup numeric, p_image numeric, p_video numeric)
returns numeric language sql stable security definer set search_path = '' as $$
  select case
    when not p_ok then 0
    when p_agent = 'image_render' then p_image
    when p_agent = 'video_render' then p_video
    when p_agent = 'voice_render' then coalesce((select s.value::numeric from app.platform_settings s where s.name = 'CREDIT_PER_VOICE'), 5)
    when p_agent = 'ig_publish' then coalesce((select nullif(s.value, '')::numeric from app.platform_settings s where s.name = 'CREDIT_PER_IG_POST'), 2)
    else round(coalesce(p_cost_idr, 0) * p_markup / nullif(p_price, 0), 1)
  end;
$$;
revoke all on function app.run_credits(text, boolean, numeric, numeric, numeric, numeric, numeric) from public, anon, authenticated;

update app.skills set credits_note = '2 per posting' where key = 'ig-publish';
