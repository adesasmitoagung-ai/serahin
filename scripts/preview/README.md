# Pratinjau lokal dashboard tenant (tanpa Docker, tanpa data produksi)

Tujuan: setiap perubahan tampilan dilihat dan difoto sendiri sebelum PR, dengan tenant fiktif "Kopi Senja".
Tidak menyentuh Supabase produksi. Semua file kerja di folder sementara `$DIR`, database di `$DB` (milik user postgres).

```bash
DIR=/tmp/serahin-preview; DB=/var/lib/serahin-preview; mkdir -p $DIR/bin $DIR/storage $DB
# 1) Postgres 16 lokal + shim Supabase + semua migrasi
chown postgres $DB; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $DB/db -U postgres"
su postgres -c "setsid /usr/lib/postgresql/16/bin/pg_ctl -D $DB/db -o '-p 54330 -k /tmp -c listen_addresses=127.0.0.1' -l $DB/log start"
psql -h 127.0.0.1 -p 54330 -U postgres -f supabase/tests/00_local_shim.sql -f scripts/preview/shim_extra.sql
for f in supabase/migrations/*.sql; do psql -h 127.0.0.1 -p 54330 -U postgres -q -f "$f"; done
# 2) Kunci ES256, gambar contoh, data contoh
node scripts/preview/keys.mjs $DIR
mkdir -p $DIR/storage/tenant-files/11111111-1111-4111-8111-111111111111/{library,media}
node scripts/preview/images.cjs $DIR/storage/tenant-files/11111111-1111-4111-8111-111111111111
psql -h 127.0.0.1 -p 54330 -U postgres -f scripts/preview/seed.sql
# 3) PostgREST v12 (rilis GitHub, linux-static) di $DIR/bin, konfigurasi: lihat contoh di bawah, lalu gateway :54321
node scripts/preview/gateway.mjs $DIR
# 4) Token login + .env.local, jalankan Next, foto
node scripts/preview/token.mjs $DIR   # tulis $DIR/anon.txt dan $DIR/cookie.txt
npx next dev -p 3000
node scripts/preview/shoot.cjs $DIR <folder-foto> 1440 /t/kopi-senja /t/kopi-senja/produksi/buat
node scripts/preview/shoot.cjs $DIR <folder-foto> 390 /t/kopi-senja
```

Konfigurasi PostgREST (`$DIR/pgrst.conf`): `db-uri = "postgres://authenticator@127.0.0.1:54330/postgres"`,
`db-schemas = "public"`, `db-anon-role = "anon"`, `server-port = 54322`, `jwt-secret = "@$DIR/jwk.pub.json"`.
`.env.local`: `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY=<isi anon.txt>`.

Gambar contoh adalah ilustrasi buatan skrip, hanya untuk pratinjau. Jangan dipakai sebagai contoh hasil di produk.
