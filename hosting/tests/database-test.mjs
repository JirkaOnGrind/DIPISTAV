// Temporary PostgreSQL test runtime: npm install --prefix tmp/mail-qa-db --no-save --ignore-scripts @electric-sql/pglite
import { PGlite } from "../../tmp/mail-qa-db/node_modules/@electric-sql/pglite/dist/index.js";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users(id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated;
`);
for (const file of ["202610050001_order_system.sql", "202610110001_admin_mail.sql", "202610130001_hosting_mail.sql"]) {
  const source = await readFile(new URL(`../../supabase/migrations/${file}`, import.meta.url), "utf8");
  await db.exec(source.replace("create extension if not exists pgcrypto;", ""));
}
const admin = "a4c0f74d-5daa-4312-9887-08cb3417d301";
// Refresh the original starters while preserving a template customized by staff.
await db.query("update public.email_templates set subject = 'Vlastní předmět' where name = 'Poptávka pergoly'");
const copyMigration = await readFile(new URL('../../supabase/migrations/202610260001_customer_mail_copy.sql', import.meta.url), 'utf8');
await db.exec(copyMigration);
const { rows: templates } = await db.query('select name, subject, body from public.email_templates');
assert.equal(templates.find((item) => item.name === 'Poptávka pergoly').subject, 'Vlastní předmět');
for (const template of templates.filter((item) => item.name !== 'Poptávka pergoly')) {
  assert.ok(template.subject.includes('{{predmet}}'));
  assert.ok(!(template.subject + template.body).includes('{{cislo}}'));
}
await db.exec(copyMigration); // Safe to apply again.
const other = "a4c0f74d-5daa-4312-9887-08cb3417d302";
await db.query("insert into auth.users(id) values ($1), ($2)", [admin, other]);
await db.query("insert into public.admin_users(user_id,email) values ($1,'admin@example.com')", [admin]);
const { rows: [entry] } = await db.query(`insert into public.entries(reference,flow,first_name,last_name,email,phone,title)
  values('PP-TEST','pergola_inquiry','Jan','Novák','customer@example.com','777123456','Pergola') returning id`);
assert.equal((await db.query("select * from public.entry_notifications")).rows.length, 2);
const metadata = [{ name: "nabídka.pdf", size: 20, contentType: "application/pdf", sha256: "a".repeat(64) }];
const requestId = "a4c0f74d-5daa-4312-9887-08cb3417d310";
const reserve = (attachments = metadata, author = admin) => db.query("select public.reserve_admin_message($1,$2,$3,$4,$5,$6,$7) as result", [entry.id, requestId, author, "admin@example.com", "Nabídka", "Dobrý den", JSON.stringify(attachments)]);
const concurrent = await Promise.all([reserve(), reserve(), reserve()]);
assert.equal(concurrent.filter((result) => result.rows[0].result.claimed).length, 1);
assert.equal(concurrent[0].rows[0].result.message.recipient, "customer@example.com");
assert.deepEqual(concurrent[0].rows[0].result.message.attachments, metadata);
await assert.rejects(reserve([{ ...metadata[0], sha256: "b".repeat(64) }]), /REQUEST_CONFLICT/);
await assert.rejects(reserve(metadata, other), /FORBIDDEN/);
const claim = () => db.query("select public.reserve_entry_notification($1, 'customer') as result", [entry.id]);
const notified = await Promise.all([claim(), claim()]);
assert.equal(notified.filter((result) => result.rows[0].result.claimed).length, 1);
await db.query("update public.entry_notifications set status='unknown' where kind='customer'");
assert.equal((await claim()).rows[0].result.claimed, false);

await db.exec("set role anon");
await assert.rejects(db.query("select * from public.entry_notifications"), /permission denied/);
await assert.rejects(claim(), /permission denied/);
await db.exec("reset role; set role authenticated");
await db.query("select set_config('request.jwt.claim.sub', $1, false)", [other]);
assert.equal((await db.query("select * from public.entry_messages")).rows.length, 0);
assert.equal((await db.query("select * from public.entry_notifications")).rows.length, 0);
await assert.rejects(reserve(), /permission denied/);
await db.query("select set_config('request.jwt.claim.sub', $1, false)", [admin]);
assert.equal((await db.query("select * from public.entry_messages")).rows.length, 1);
assert.equal((await db.query("select * from public.entry_notifications")).rows.length, 2);
await db.exec("reset role");

// Notification and admin attempts consume one shared hourly budget.
await db.query(`insert into public.entry_messages(entry_id,request_id,author_id,author_email,recipient,subject,body)
  select $1,gen_random_uuid(),$2,'admin@example.com','customer@example.com','Subject','Body' from generate_series(1,48)`, [entry.id, admin]);
await assert.rejects(db.query("select public.reserve_entry_notification($1, 'staff')", [entry.id]), /RATE_LIMIT/);
assert.equal((await db.query("select status from public.entry_notifications where kind='staff'")).rows[0].status, "pending");
await db.close();
console.log("PostgreSQL migrations, queue claims, conflicts, shared limits and RLS passed.");
