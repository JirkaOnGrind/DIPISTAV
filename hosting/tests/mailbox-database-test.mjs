import { PGlite } from "../../tmp/mail-qa-db/node_modules/@electric-sql/pglite/dist/index.js";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
  `);
  for (const file of [
    "202610050001_order_system.sql",
    "202610110001_admin_mail.sql",
    "202610130001_hosting_mail.sql",
    "202610270001_mailbox_replies.sql",
    "202611030001_admin_trash.sql",
    "202611030003_admin_unread.sql",
  ]) {
    await db.exec(
      (
        await readFile(new URL(`../../supabase/migrations/${file}`, import.meta.url), "utf8")
      ).replace("create extension if not exists pgcrypto;", ""),
    );
  }
  const admin = "a4c0f74d-5daa-4312-9887-08cb3417d301";
  const other = "a4c0f74d-5daa-4312-9887-08cb3417d302";
  await db.query("insert into auth.users(id) values ($1), ($2)", [admin, other]);
  await db.query("insert into public.admin_users(user_id,email) values ($1,'admin@example.com')", [
    admin,
  ]);
  await db.query("select public.mark_mailbox_read('42:7')");
  await db.query("select public.set_mailbox_deleted('42:7', true)");
  assert.ok(
    (
      await db.query(
        "select read_at, deleted_at from public.mailbox_message_state where source_key='42:7'",
      )
    ).rows[0].read_at,
  );
  await db.query("select public.mark_mailbox_read('42:7')");
  assert.ok(
    (await db.query("select deleted_at from public.mailbox_message_state where source_key='42:7'"))
      .rows[0].deleted_at,
  );
  await db.query("select public.set_mailbox_deleted('42:7', false)");
  assert.ok(
    (await db.query("select read_at from public.mailbox_message_state where source_key='42:7'"))
      .rows[0].read_at,
  );
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select public.mark_mailbox_read('42:7')"), /permission denied/);
  await db.exec("reset role");
  await db.query("delete from public.mailbox_message_state where source_key='42:7'");
  const request = "a4c0f74d-5daa-4312-9887-08cb3417d310";
  const reserve = (id = request, author = admin, body = "Dobrý den") =>
    db.query("select public.reserve_mailbox_reply($1,$2,$3,$4,$5,$6,$7,$8) as result", [
      id,
      "42:7",
      author,
      "admin@example.com",
      "contact@example.com",
      "Re: Dotaz",
      body,
      "[]",
    ]);
  const concurrent = await Promise.all([reserve(), reserve(), reserve()]);
  assert.equal(concurrent.filter((item) => item.rows[0].result.claimed).length, 1);
  await assert.rejects(reserve(request, admin, "Změněný obsah"), /REQUEST_CONFLICT/);
  await assert.rejects(reserve(request, other), /FORBIDDEN/);
  await db.query("update public.mailbox_replies set status='unknown'");
  assert.equal((await reserve()).rows[0].result.claimed, false);
  await reserve("a4c0f74d-5daa-4312-9887-08cb3417d311");
  await reserve("a4c0f74d-5daa-4312-9887-08cb3417d312");
  await assert.rejects(reserve("a4c0f74d-5daa-4312-9887-08cb3417d313"), /RATE_LIMIT/);

  await db.exec("set role anon");
  await assert.rejects(db.query("select * from public.mailbox_replies"), /permission denied/);
  await assert.rejects(reserve(), /permission denied/);
  await db.exec("reset role; set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [other]);
  assert.equal((await db.query("select * from public.mailbox_replies")).rows.length, 0);
  await assert.rejects(reserve(), /permission denied/);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [admin]);
  assert.equal((await db.query("select * from public.mailbox_replies")).rows.length, 3);
  await assert.rejects(db.query("delete from public.mailbox_replies"), /permission denied/);
  await assert.rejects(
    db.query("update public.mailbox_replies set status='accepted'"),
    /permission denied/,
  );
  await db.exec("reset role");
  assert.equal((await db.query("select * from public.entries")).rows.length, 0);
  assert.equal((await db.query("select * from public.entry_messages")).rows.length, 0);
  assert.equal((await db.query("select * from public.entry_notifications")).rows.length, 0);
  await db.query(`insert into public.entries(reference, flow, first_name, last_name, email, phone, title)
    values ('TRASH-TEST', 'order', 'Test', 'Customer', 'test@example.com', '123', 'Test')`);
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [other]);
  assert.equal(
    (await db.query("update public.entries set deleted_at=now() returning id")).rows.length,
    0,
  );
  assert.equal(
    (await db.query("update public.entries set read_at=now() returning id")).rows.length,
    0,
  );
  await assert.rejects(
    db.query("select public.set_mailbox_deleted('42:7',true)"),
    /permission denied/,
  );
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [admin]);
  assert.equal(
    (await db.query("update public.entries set deleted_at=now() returning id")).rows.length,
    1,
  );
  assert.equal(
    (await db.query("update public.entries set deleted_at=null returning status")).rows[0].status,
    "new",
  );
  assert.ok(
    (await db.query("update public.entries set read_at=now() returning read_at")).rows[0].read_at,
  );
  assert.equal((await db.query("select status from public.entries")).rows[0].status, "new");
  await assert.rejects(db.query("delete from public.entries"), /permission denied/);
  await assert.rejects(db.query("select * from public.mailbox_message_state"), /permission denied/);
  await db.exec("reset role; set role service_role");
  await db.query("select public.set_mailbox_deleted('42:7',true)");
  assert.equal(
    (await db.query("select deleted_at is not null as deleted from public.mailbox_message_state"))
      .rows[0].deleted,
    true,
  );
  await db.query("select public.set_mailbox_deleted('42:7',false)");
  assert.equal(
    (await db.query("select deleted_at from public.mailbox_message_state")).rows[0].deleted_at,
    null,
  );
  await db.exec("reset role");
  // Hourly cap remains effective after the per-minute window.
  await db.query("update public.mailbox_replies set created_at = now() - interval '2 minutes'");
  for (let i = 3; i < 10; i++) {
    await reserve(`a4c0f74d-5daa-4312-9887-08cb3417d3${String(10 + i).padStart(2, "0")}`);
    await db.query("update public.mailbox_replies set created_at = now() - interval '2 minutes'");
  }
  await assert.rejects(reserve("a4c0f74d-5daa-4312-9887-08cb3417d399"), /RATE_LIMIT/);
  console.log(
    "Mailbox database checks passed: RLS, permissions, duplicate/conflicting requests, uncertain attempts, rate limits, inquiry isolation.",
  );
} finally {
  await db.close();
}
