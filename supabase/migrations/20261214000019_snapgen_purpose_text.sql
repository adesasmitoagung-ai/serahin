-- Clearer description for the SnapGen key in Pusat Kendali > Integrasi & API Key.
-- SnapGen is a multi-model gateway (video, image, voice, text); serahin uses it today for tenant videos
-- when a tenant's video engine is set to SnapGen. Text only: no schema change.
update app.provider_keys
   set purpose = 'Gateway AI SnapGen: video (Seedance, Veo 3.1, Kling), gambar, dan suara. Saat ini dipakai untuk video tenant yang mesin videonya diatur ke SnapGen.'
 where name = 'SNAPGEN_API_KEY';
update app.provider_keys
   set purpose = 'Video AI Twin: avatar wajah dan suara pemilik bisnis (dipakai Dimas)'
 where name = 'HEYGEN_API_KEY';
