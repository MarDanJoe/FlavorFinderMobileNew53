const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const exportsObject = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync("src/services/library.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  { exports: exportsObject },
);
const { PersistentLibrary, parseLibrary } = exportsObject;
const restaurant = (id) => ({
  id,
  name: id,
  rating: 4,
  distance: 0,
  location: {},
  categories: [],
});
function storage() {
  const map = new Map();
  return {
    map,
    getItem: async (key) => map.get(key) || null,
    setItem: async (key, data) => {
      map.set(key, data);
    },
  };
}
test("concurrent saves are serialized without dropping restaurants", async () => {
  const store = new PersistentLibrary(storage(), "a");
  await store.load();
  await Promise.all(
    ["one", "two"].map((id) =>
      store.mutate((data) => ({
        ...data,
        favorites: [...data.favorites, restaurant(id)],
      })),
    ),
  );
  assert.equal(store.data.favorites.map((r) => r.id).join(","), "one,two");
});
test("failed writes preserve the last persisted library", async () => {
  const io = storage();
  const store = new PersistentLibrary(io, "a");
  await store.load();
  io.setItem = async () => {
    throw new Error("disk unavailable");
  };
  await assert.rejects(
    store.mutate((data) => ({ ...data, favorites: [restaurant("lost")] })),
  );
  assert.equal(store.data.favorites.length, 0);
});
test("accounts have separate libraries and preferences survive reload", async () => {
  const io = storage();
  const first = new PersistentLibrary(io, "first");
  await first.load();
  await first.mutate((data) => ({
    favorites: [restaurant("one")],
    preferences: { ...data.preferences, radius: 1609, cuisine: "pizza" },
  }));
  const second = new PersistentLibrary(io, "second");
  await second.load();
  assert.equal(second.data.favorites.length, 0);
  const restored = new PersistentLibrary(io, "first");
  await restored.load();
  assert.equal(restored.data.favorites[0].id, "one");
  assert.equal(restored.data.preferences.cuisine, "pizza");
});
test("corrupt storage is not silently overwritten and invalid preferences are normalized", async () => {
  const io = storage();
  io.map.set("a", "broken");
  const store = new PersistentLibrary(io, "a");
  await assert.rejects(store.load());
  await assert.rejects(store.mutate((data) => data));
  assert.equal(io.map.get("a"), "broken");
  const data = parseLibrary(
    JSON.stringify({
      favorites: [],
      preferences: {
        radius: -1,
        rating: 100,
        price: ["invalid"],
        openNow: "false",
      },
    }),
  );
  assert.equal(data.preferences.radius, 8047);
  assert.equal(data.preferences.rating, 0);
  assert.equal(data.preferences.price.length, 0);
  assert.equal(data.preferences.openNow, false);
});

test("sorts preserve ties and put unknown prices last in either direction", () => {
  const items = [
    { id: "unknown", rating: 4, distance: 3 },
    { id: "cheap", rating: 5, distance: 2, price: "$" },
    { id: "expensive", rating: 5, distance: 1, price: "$$$" },
  ];
  const ids = (sort) =>
    exportsObject
      .sortRestaurants(items, sort)
      .map((r) => r.id)
      .join(",");
  assert.equal(ids("price_asc"), "cheap,expensive,unknown");
  assert.equal(ids("price_desc"), "expensive,cheap,unknown");
  assert.equal(ids("rating"), "cheap,expensive,unknown");
  assert.equal(ids("distance"), "expensive,cheap,unknown");
  assert.equal(items[0].id, "unknown");
  assert.equal(
    parseLibrary(
      JSON.stringify({ favorites: [], preferences: { sort: "bad" } }),
    ).preferences.sort,
    "distance",
  );
  assert.equal(
    parseLibrary(
      JSON.stringify({ favorites: [], preferences: { sort: "rating" } }),
    ).preferences.sort,
    "rating",
  );
});

test("hotel filter uses explicit categories and missing sort defaults to distance", () => {
  assert.equal(
    exportsObject.isHotelListing([
      { alias: "restaurant" },
      { alias: "lodging" },
    ]),
    true,
  );
  assert.equal(exportsObject.isHotelListing([{ alias: "resort_hotel" }]), true);
  assert.equal(exportsObject.isHotelListing([{ alias: "restaurant" }]), false);
  assert.equal(exportsObject.isHotelListing([]), false);
  assert.equal(
    parseLibrary(JSON.stringify({ favorites: [], preferences: {} })).preferences
      .sort,
    "distance",
  );
  assert.equal(
    parseLibrary(
      JSON.stringify({
        favorites: [],
        preferences: { sort: "recommended", hideHotels: true },
      }),
    ).preferences.sort,
    "recommended",
  );
  assert.equal(
    parseLibrary(
      JSON.stringify({ favorites: [], preferences: { hideHotels: true } }),
    ).preferences.hideHotels,
    true,
  );
});

test("radius expansion chooses the next distance and respects the provider maximum", () => {
  assert.equal(exportsObject.nextSearchRadius(8047).miles, 10);
  assert.equal(exportsObject.nextSearchRadius(24140).miles, 25);
  assert.equal(exportsObject.nextSearchRadius(40234).miles, 30);
  assert.equal(exportsObject.nextSearchRadius(48280), null);
  assert.equal(exportsObject.nextSearchRadius(50000), null);
});
