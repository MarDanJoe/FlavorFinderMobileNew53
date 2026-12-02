const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const subject = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
test("atomic request admission enforces spend, daily and per-user limits without charging rejected calls", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table public.request_buckets(bucket text primary key,count integer not null,expires_at timestamptz not null);
      alter table public.request_buckets enable row level security;`);
    await db.exec(
      fs.readFileSync(
        "supabase/migrations/202612020001_places_budget.sql",
        "utf8",
      ),
    );
    const reserve = async (kind, daily = 3000) =>
      (
        await db.query(
          "select public.reserve_restaurant_request($1,$2,$3) as decision",
          [subject, kind, daily],
        )
      ).rows[0].decision;
    const spend = async () =>
      Number(
        (
          await db.query(
            "select reserved_microusd from public.places_monthly_budget",
          )
        ).rows[0].reserved_microusd,
      );
    const seed = await spend();
    assert.ok(seed > 0); // Prior usage is reserved, never silently reset to zero.
    await db.exec(
      "update public.places_monthly_budget set reserved_microusd=0, limit_microusd=42000;",
    );
    assert.equal(await reserve("photo"), "ok");
    assert.equal(await reserve("search"), "ok");
    assert.equal(await spend(), 42000);
    assert.equal(await reserve("photo"), "budget");
    assert.equal(await spend(), 42000);
    assert.equal(
      (
        await db.query(
          "select count from public.request_buckets where bucket like 'day:%'",
        )
      ).rows[0].count,
      2,
    );
    await db.exec(
      "update public.places_monthly_budget set limit_microusd=90000000;",
    );
    assert.equal(await reserve("photo", 2), "daily");
    assert.equal(await spend(), 42000);
    await db.exec(
      "update public.request_buckets set count=3000 where bucket like 'day:%';",
    );
    assert.equal(await reserve("photo", 999999), "daily"); // Server ceiling cannot be bypassed by a higher secret.
    await db.exec("delete from public.request_buckets;");
    for (let i = 0; i < 60; i++) assert.equal(await reserve("photo"), "ok");
    const beforeRate = await spend();
    assert.equal(await reserve("search"), "rate");
    assert.equal(await spend(), beforeRate);
    await db.exec(
      "delete from public.request_buckets; update public.places_monthly_budget set reserved_microusd=90000000;",
    );
    assert.equal(
      (
        await db.query(
          "select public.take_restaurant_quota($1,3000) as allowed",
          [subject],
        )
      ).rows[0].allowed,
      false,
    );
    await assert.rejects(reserve("unknown"), /Unknown request kind/);
    await db.exec("set role authenticated;");
    await assert.rejects(reserve("photo"), /permission denied/);
    await assert.rejects(
      db.query("select * from public.places_monthly_budget"),
      /permission denied/,
    );
    await db.exec(
      "reset role; delete from public.places_monthly_budget; delete from public.request_buckets;",
    );
    assert.equal(await reserve("photo"), "ok"); // Future month initialization starts at zero.
    assert.equal(await spend(), 7000);
  } finally {
    await db.close();
  }
});
