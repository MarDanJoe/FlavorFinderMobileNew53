const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
test("private visits require accepted friendship and blocking removes access", async () => {
  const db = new PGlite();
  const a = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    b = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    c = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,is_anonymous boolean default false);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.uid',true),'')::uuid$$;
 grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
 insert into auth.users(id) values('${a}'),('${b}'),('${c}');`);
    await db.exec(
      fs.readFileSync(
        "supabase/migrations/202612100001_private_social.sql",
        "utf8",
      ),
    );
    const as = async (id) =>
      db.exec(`reset role; set request.uid='${id}'; set role authenticated;`);
    await as(a);
    await db.exec(
      `insert into social_profiles values('${a}','alice','Alice');`,
    );
    await as(b);
    await db.exec(`insert into social_profiles values('${b}','bob','Bob');`);
    await as(c);
    await db.exec(
      `insert into social_profiles values('${c}','carol','Carol');`,
    );
    await as(a);
    await db.exec(`insert into dining_visits(user_id,place_id,place_label,share_with_friends,overall) values('${a}','place_1','My dinner',true,5),('${a}','place_2','Private dinner',false,4);
 insert into friendships(requester,recipient) values('${a}','${b}');`);
    const count = async () =>
      Number(
        (await db.query("select count(*) as n from dining_visits")).rows[0].n,
      );
    await as(b);
    assert.equal(await count(), 0);
    await db.exec(
      `update friendships set accepted=true where requester='${a}';`,
    );
    assert.equal(await count(), 1);
    await assert.rejects(
      db.exec(`update friendships set requester='${c}' where requester='${a}'`),
    );
    await as(c);
    assert.equal(await count(), 0);
    await as(b);
    await db.exec(`insert into social_blocks values('${b}','${a}')`);
    assert.equal(await count(), 0);
    await db.exec(`delete from social_blocks where blocker='${b}'`);
    assert.equal(await count(), 0); // Unblocking does not restore friendship.
    await as(a);
    assert.equal(await count(), 2);
    await assert.rejects(
      db.exec(
        `insert into dining_visits(user_id,place_id,place_label,food_quality) values('${a}','bad','Invalid rating',6)`,
      ),
    );
    await as(c);
    const lookup = await db.query("select * from find_social_profile('alice')");
    assert.equal(lookup.rows[0].handle, "alice");
    assert.equal("email" in lookup.rows[0], false);
    await assert.rejects(
      db.exec(
        `insert into dining_visits(user_id,place_id,place_label) values('${a}','spoof','Not mine')`,
      ),
    );
    await as(a);
    await db.exec(`delete from dining_visits where place_id='place_1'`);
    assert.equal(await count(), 1);
  } finally {
    await db.close();
  }
});
