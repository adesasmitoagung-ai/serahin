\set T '11111111-1111-4111-8111-111111111111'
\set U '22222222-2222-4222-8222-222222222222'
insert into auth.users(id,email) values (:'U','pemilik@kopisenja.test') on conflict do nothing;
insert into tenants(id,slug,name,code_prefix) values (:'T','kopi-senja','Kopi Senja','KS') on conflict do nothing;
insert into memberships(tenant_id,user_id,role) values (:'T',:'U','owner') on conflict do nothing;
insert into tenant_config(tenant_id,branding,video_cost_cap) values (:'T','{"preset":"book","display_name":"Kopi Senja"}',200)
  on conflict (tenant_id) do update set branding=excluded.branding;
insert into tenant_limits(tenant_id,monthly_credit_quota) values (:'T',3000) on conflict (tenant_id) do update set monthly_credit_quota=3000;
insert into tenant_employees(tenant_id,employee_id,status,source,starts_at)
select :'T', e, 'active','manual', now()-interval '30 days' from unnest(array['nadia','hazna','aiza','laras','bima','arif','sekar','tari','dimas','nathan','citra','wulan']) e
on conflict do nothing;
insert into app.feature_stages(key,stage) values ('studio.foto','aktif'),('studio.gambar_referensi','aktif'),('studio.model_ai','aktif') on conflict (key) do update set stage=excluded.stage;
delete from kb_documents where tenant_id=:'T';
delete from studio_characters where tenant_id=:'T';
insert into kb_documents(tenant_id,title,kind,content_text,status) values
 (:'T','Info produk: Cold brew Kopi Senja','product','Cold brew 250 ml, diseduh 18 jam, Rp28.000. Tanpa pengawet, tahan 5 hari di kulkas.','ready'),
 (:'T','FAQ pelanggan','faq','Bisa kirim instan se-kota. Pesan via WhatsApp.','ready');
insert into claim_rules(tenant_id,rule_type,value) select :'T','blocked','menyembuhkan' where not exists (select 1 from claim_rules where tenant_id=:'T');
insert into media_library(id,tenant_id,kind,title,storage_path,mime,bytes,source) values
 ('a0000000-0000-4000-8000-000000000001',:'T','produk','Botol cold brew',:'T'||'/library/botol.png','image/png',50000,'upload'),
 ('a0000000-0000-4000-8000-000000000002',:'T','produk','Es kopi susu gula aren',:'T'||'/library/gelas.png','image/png',50000,'upload'),
 ('a0000000-0000-4000-8000-000000000003',:'T','foto','Kedai Senja',:'T'||'/library/kedai.png','image/png',50000,'upload'),
 ('a0000000-0000-4000-8000-000000000004',:'T','logo','Logo Kopi Senja',:'T'||'/library/logo.png','image/png',50000,'upload'),
 ('a0000000-0000-4000-8000-000000000005',:'T','model','Model AI Raka',:'T'||'/library/model1.png','image/png',50000,'ai'),
 ('a0000000-0000-4000-8000-000000000006',:'T','model','Model AI Sari',:'T'||'/library/model2.png','image/png',50000,'ai'),
 ('a0000000-0000-4000-8000-000000000007',:'T','referensi','Botol di meja kayu',:'T'||'/library/ref1.png','image/png',50000,'ai')
on conflict do nothing;
insert into studio_characters(tenant_id,name,description,voice,photo_id) values (:'T','Raka','Barista ramah, bicara santai seperti teman.',null,'a0000000-0000-4000-8000-000000000005');
-- konten di berbagai tahap
insert into content_items(id,tenant_id,plan_date,format,platforms,status,hook,goal,source_mode,credit_estimate,qc_score,script) values
 ('c0000000-0000-4000-8000-000000000001',:'T',current_date,'video_scenes','{tiktok,instagram}','pending_approval','Pagi kamu butuh ini: cold brew 18 jam','jualan','produk',140,92,
  '{"hook":"Pagi kamu butuh ini","scenes":[{"seconds":7,"visual":"Botol di meja","voiceover":"Pagi kamu butuh ini."},{"seconds":8,"visual":"Proses seduh","voiceover":"Diseduh 18 jam."},{"seconds":7,"visual":"Kedai","voiceover":"Ambil di kedai."},{"seconds":8,"visual":"WhatsApp","voiceover":"Pesan via WhatsApp."}],"captions":{"tiktok":"Cold brew 18 jam ☕"}}'),
 ('c0000000-0000-4000-8000-000000000002',:'T',current_date,'video_scenes','{instagram}','pending_approval','Es kopi susu gula aren, manisnya pas','jualan','foto',20,88,'{"hook":"Manisnya pas"}'),
 ('c0000000-0000-4000-8000-000000000003',:'T',current_date-1,'video_scenes','{tiktok}','producing','3 alasan cold brew lebih ramah lambung','edukasi','produk',140,90,'{"hook":"3 alasan"}'),
 ('c0000000-0000-4000-8000-000000000004',:'T',current_date-2,'video_scenes','{tiktok,instagram}','ready','Dari biji ke botol dalam 18 jam','awareness','produk',140,94,
  '{"hook":"Dari biji ke botol","scenes":[{"seconds":7,"visual":"Botol","voiceover":"Dari biji ke botol."}]}'),
 ('c0000000-0000-4000-8000-000000000005',:'T',current_date-3,'video_scenes','{instagram}','published','Kenalan sama Raka, barista Kopi Senja','awareness','produk',140,91,'{"hook":"Kenalan sama Raka"}'),
 ('c0000000-0000-4000-8000-000000000006',:'T',current_date,'video_scenes','{tiktok}','scripting','Promo 2 botol hemat 10 ribu','jualan','produk',140,null,'{}')
on conflict do nothing;
insert into assets(tenant_id,content_item_id,kind,provider,status,storage_path,position,scene_index) values
 (:'T','c0000000-0000-4000-8000-000000000001','image','apimart','ready',:'T'||'/media/s1.png',0,0),
 (:'T','c0000000-0000-4000-8000-000000000001','image','apimart','ready',:'T'||'/media/s2.png',1,1),
 (:'T','c0000000-0000-4000-8000-000000000001','image','apimart','ready',:'T'||'/media/s3.png',2,2),
 (:'T','c0000000-0000-4000-8000-000000000001','image','apimart','ready',:'T'||'/media/s4.png',3,3),
 (:'T','c0000000-0000-4000-8000-000000000002','image','library','ready',:'T'||'/library/gelas.png',0,0),
 (:'T','c0000000-0000-4000-8000-000000000004','image','apimart','ready',:'T'||'/media/s1.png',0,0),
 (:'T','c0000000-0000-4000-8000-000000000005','image','apimart','ready',:'T'||'/library/model1.png',0,0);
insert into contacts(tenant_id,segment,name,phone,source,stage,score,next_action,stage_by) values
 (:'T','lead','Dewi Anggraini','081234567801','instagram','hot',86,'Kirim harga paket 2 botol','ai'),
 (:'T','lead','Budi Santoso','081234567802','whatsapp','hot',80,'Tawarkan kirim instan','ai'),
 (:'T','lead','Rina Kartika','081234567803','tiktok','warm',55,'Kirim video testimoni','ai'),
 (:'T','lead','Agus Pratama','081234567804','instagram','cold',20,'Masuk antrean follow-up','ai');
insert into jobs(tenant_id,kind,status,payload) values (:'T','studio_script','running','{}'),(:'T','publish','done','{}');
insert into agent_runs(tenant_id,agent,model,ok,employee_id,cost_idr,duration_ms,created_at) values
 (:'T','sekar.script','m',true,'sekar',4000,9000,now()-interval '20 minutes'),
 (:'T','dimas.render','m',true,'dimas',60000,60000,now()-interval '2 hours'),
 (:'T','tari.qc','m',true,'tari',1500,4000,now()-interval '30 minutes'),
 (:'T','arif.angle','m',true,'arif',2500,5000,now()-interval '1 hour');
