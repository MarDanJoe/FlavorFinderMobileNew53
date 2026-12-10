import type { Restaurant } from "../hooks/useRestaurants";
export const restaurantSortOptions = [
  { value: "recommended", label: "Recommended" },
  { value: "distance", label: "Nearest first" },
  { value: "rating", label: "Highest rated" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
] as const;
export type RestaurantSort = (typeof restaurantSortOptions)[number]["value"];
export function sortRestaurants<
  T extends { distance: number; rating: number; price?: string },
>(items: T[], sort: RestaurantSort = "recommended"): T[] {
  const result = [...items];
  if (sort === "recommended") return result;
  return result.sort((a, b) => {
    if (sort === "distance")
      return (
        (Number.isFinite(a.distance) ? a.distance : Infinity) -
        (Number.isFinite(b.distance) ? b.distance : Infinity)
      );
    if (sort === "rating") return b.rating - a.rating;
    const price = (p?: string) => (p && /^\${1,4}$/.test(p) ? p.length : null);
    const left = price(a.price),
      right = price(b.price);
    if (left === null || right === null)
      return left === right ? 0 : left === null ? 1 : -1;
    return sort === "price_desc" ? right - left : left - right;
  });
}
export interface Preferences {
  sort?: RestaurantSort;
  hideHotels?: boolean;
  radius: number;
  rating: number;
  price: string[];
  cuisine: string;
  openNow: boolean;
}
export interface LibraryData {
  favorites: Restaurant[];
  preferences: Preferences;
}
export const defaultPreferences: Preferences = {
  sort: "distance",
  hideHotels: false,
  radius: 8047,
  rating: 0,
  price: [],
  cuisine: "",
  openNow: false,
};
interface Storage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}
const emptyLibrary = (): LibraryData => ({
  favorites: [],
  preferences: { ...defaultPreferences, price: [] },
});
export function parseLibrary(raw: string | null): LibraryData {
  if (!raw) return emptyLibrary();
  const data = JSON.parse(raw);
  if (!data || !Array.isArray(data.favorites))
    throw new Error("Your saved library could not be read.");
  const p = data.preferences || {};
  return {
    favorites: data.favorites.filter(
      (r: any) =>
        typeof r?.id === "string" &&
        typeof r?.name === "string" &&
        r.location &&
        Number.isFinite(r.rating) &&
        Number.isFinite(r.distance) &&
        Array.isArray(r.categories),
    ),
    preferences: {
      radius:
        Number.isFinite(p.radius) && p.radius >= 1 && p.radius <= 50000
          ? p.radius
          : defaultPreferences.radius,
      rating:
        Number.isFinite(p.rating) && p.rating >= 0 && p.rating <= 5
          ? p.rating
          : 0,
      price: Array.isArray(p.price)
        ? p.price.filter((price: string) =>
            ["$", "$$", "$$$", "$$$$"].includes(price),
          )
        : [],
      cuisine: typeof p.cuisine === "string" ? p.cuisine.slice(0, 100) : "",
      openNow: p.openNow === true,
      hideHotels: p.hideHotels === true,
      sort: restaurantSortOptions.some((option) => option.value === p.sort)
        ? p.sort
        : "distance",
    },
  };
}
export class PersistentLibrary {
  data = emptyLibrary();
  private loaded = false;
  private pending: Promise<unknown> = Promise.resolve();
  constructor(
    private storage: Storage,
    private key: string,
  ) {}
  load(after?: PersistentLibrary): Promise<LibraryData> {
    this.loaded = false;
    // A replacement view must read after the preceding store's queued writes.
    // Keep the read in this queue too so consecutive reloads inherit the barrier.
    const task = (after?.pending ?? this.pending)
      .catch(() => {})
      .then(async () => {
        this.data = parseLibrary(await this.storage.getItem(this.key));
        this.loaded = true;
        return this.data;
      });
    this.pending = task;
    return task;
  }
  mutate(update: (data: LibraryData) => LibraryData): Promise<LibraryData> {
    const task = this.pending
      .catch(() => {})
      .then(async () => {
        if (!this.loaded)
          throw new Error(
            "Your library could not be loaded. Retry loading before saving changes.",
          );
        const next = update(this.data);
        await this.storage.setItem(this.key, JSON.stringify(next));
        // Publish only after successful persistence. Failed writes never claim success.
        this.data = next;
        return next;
      });
    this.pending = task;
    return task;
  }
}

export function isHotelListing(categories: Array<{ alias: string }>): boolean {
  return categories.some(({ alias }) =>
    [
      "lodging",
      "hotel",
      "motel",
      "resort_hotel",
      "extended_stay_hotel",
      "hostel",
      "inn",
      "bed_and_breakfast",
      "guest_house",
    ].includes(alias),
  );
}

export function nextSearchRadius(
  radius: number,
): { meters: number; miles: number } | null {
  const miles = [1, 5, 10, 15, 25, 30].find(
    (value) => Math.round(value * 1609.34) > radius + 2,
  );
  return miles ? { meters: Math.round(miles * 1609.34), miles } : null;
}
