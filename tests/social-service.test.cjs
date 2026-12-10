const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
test("visits send only user-authored ratings under the captured owner token", async () => {
  const exports = {};
  let payload, options;
  const client = {
    from: () => ({
      insert: async (p) => {
        payload = p;
        return { data: null, error: null };
      },
    }),
  };
  new Function(
    "exports",
    "require",
    "process",
    ts.transpileModule(fs.readFileSync("src/services/social.ts", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
  )(
    exports,
    (name) =>
      name === "./supabase"
        ? {
            supabase: {
              auth: {
                getSession: async () => ({
                  data: { session: { access_token: "owner-token" } },
                }),
                getUser: async () => ({
                  data: { user: { id: "owner", is_anonymous: false } },
                }),
              },
            },
          }
        : {
            createClient: (_url, _key, opts) => {
              options = opts;
              return client;
            },
          },
    {
      env: {
        EXPO_PUBLIC_SUPABASE_URL: "https://example.test",
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test",
      },
    },
  );
  await exports.socialAction(
    "owner",
    "visit",
    {
      place_id: "place",
      place_label: "Dinner",
      visited_on: "2026-12-10",
      overall: 5,
      ambiance: 4,
      food_quality: 5,
      service: 3,
      value_for_money: 4,
      image_url: "provider-photo",
    },
    "",
  );
  assert.equal(payload.user_id, "owner");
  assert.equal(payload.share_with_friends, false);
  assert.equal(payload.overall, 5);
  assert.equal(payload.food_quality, 5);
  assert.equal("image_url" in payload, false);
  assert.equal(options.global.headers.Authorization, "Bearer owner-token");
  await assert.rejects(
    exports.socialAction("owner", "visit", { overall: 6 }),
    /1 to 5/,
  );
  await assert.rejects(
    exports.socialAction("different-user", "find", { handle: "alice" }),
    /sign in/,
  );
});
