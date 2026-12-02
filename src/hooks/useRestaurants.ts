import { DEMO_MODE } from "../config/demo";
import { useState, useEffect, useCallback, useRef } from "react";
import * as Location from "expo-location";
import { searchRestaurants } from "../services/api";
import { ENV } from "../config/env";
import {
  sortRestaurants,
  isHotelListing,
  type RestaurantSort,
} from "../services/library";

// Helper function to calculate distance between two points using Haversine formula
const calculateDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number => {
  const R = 3959; // Radius of the earth in miles
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) *
      Math.cos(deg2rad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in miles
  return d;
};

const deg2rad = (deg: number): number => {
  return deg * (Math.PI / 180);
};

export interface Restaurant {
  saved_details_unavailable?: boolean;
  provider_attributions?: Array<{ provider: string; providerUri?: string }>;
  photo_source_uri?: string;
  photo_attributions?: Array<{
    displayName: string;
    uri?: string;
    photoUri?: string;
    sourceUri?: string;
  }>;
  id: string;
  name: string;
  image_url: string;
  rating: number;
  price?: string;
  categories: Array<{ alias: string; title: string }>;
  location: {
    address1: string;
    city: string;
    state: string;
    zip_code: string;
  };
  coordinates: {
    latitude: number;
    longitude: number;
  };
  phone: string;
  distance: number;
  is_open_now?: boolean;
  website?: string;
}

interface UseRestaurantsParams {
  sort?: RestaurantSort;
  enabled?: boolean;
  searchLocation?: { latitude: number; longitude: number };
  radius?: number;
  rating?: number;
  price?: string[];
  cuisine?: string;
  openNow?: boolean;
  hideHotels?: boolean;
}

export const useRestaurants = (params?: UseRestaurantsParams) => {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [resultsKey, setResultsKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resolvedLocation, setResolvedLocation] = useState<{
    key: string;
    position: Location.LocationObject;
  } | null>(null);
  const [locationRetry, setLocationRetry] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const nextPageToken = useRef<string | undefined>(undefined);
  const seen = useRef(new Set<string>());
  const generation = useRef(0);
  const fetching = useRef(false);
  const radius = params?.radius ?? ENV.DEFAULTS.SEARCH_RADIUS;
  const rating = params?.rating ?? 0;
  const cuisine = params?.cuisine ?? "";
  const openNow = params?.openNow ?? false;
  const hideHotels = params?.hideHotels ?? false;
  const prices = JSON.stringify(params?.price ?? []);
  const enabled = params?.enabled !== false;
  const sort = params?.sort ?? "distance";
  const sourceOrder = useRef(new Map<string, number>());
  const sortRef = useRef(sort);
  sortRef.current = sort;
  useEffect(() => {
    setRestaurants((items) =>
      sort === "recommended"
        ? [...items].sort(
            (a, b) =>
              (sourceOrder.current.get(a.id) ?? 0) -
              (sourceOrder.current.get(b.id) ?? 0),
          )
        : sortRestaurants(items, sort),
    );
    setCurrentIndex(0);
    if (restaurants.length) setError(null);
  }, [sort]);
  // Coordinates belong to a specific selection/retry. Never reuse the previous
  // city's position while a new device-location request is pending or denied.
  const locationKey = JSON.stringify([
    enabled,
    locationRetry,
    params?.searchLocation?.latitude,
    params?.searchLocation?.longitude,
  ]);
  const searchKey = JSON.stringify([
    locationKey,
    radius,
    rating,
    prices,
    cuisine,
    openNow,
    hideHotels,
    refreshVersion,
  ]);
  // Never expose a previous area's cards, even before effects clear state.
  const currentResults = resultsKey === searchKey ? restaurants : [];
  const location =
    resolvedLocation?.key === locationKey ? resolvedLocation.position : null;

  useEffect(() => {
    let active = true;
    if (!enabled) {
      setLoading(false);
      return;
    }
    const setLocation = (position: Location.LocationObject) => {
      if (active) setResolvedLocation({ key: locationKey, position });
    };
    setLoading(true);
    setError(null);
    (async () => {
      try {
        if (params?.searchLocation) {
          if (active)
            setLocation({
              coords: params.searchLocation,
            } as Location.LocationObject);
          return;
        }
        if (DEMO_MODE) {
          if (active)
            setLocation({
              coords: { latitude: 40.7128, longitude: -74.006 },
            } as Location.LocationObject);
          return;
        }
        let locationTimer: ReturnType<typeof setTimeout> | undefined;
        let position: Location.LocationObject;
        try {
          position = await Promise.race([
            (async () => {
              const { status } =
                await Location.requestForegroundPermissionsAsync();
              if (status !== "granted")
                throw new Error(
                  "Location access was denied. Choose a city to find restaurants.",
                );
              if (!active) throw new Error("Location request cancelled.");
              return Location.getCurrentPositionAsync({});
            })(),
            new Promise<never>((_, reject) => {
              locationTimer = setTimeout(
                () =>
                  reject(
                    new Error(
                      "Location access is taking too long. Choose a city or ZIP code above to find restaurants.",
                    ),
                  ),
                20000,
              );
            }),
          ]);
        } finally {
          if (locationTimer) clearTimeout(locationTimer);
        }
        if (active) setLocation(position);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to get your location",
          );
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [locationKey]);

  const fetchPage = useCallback(
    async (firstPage: boolean, requestGeneration: number) => {
      if (!enabled || !location || fetching.current) return;
      fetching.current = true;
      setLoading(true);
      setError(null);
      try {
        let token = firstPage ? undefined : nextPageToken.current;
        const selectedPrices: string[] = JSON.parse(prices);
        // Continue through pages whose restaurants are all excluded by filters.
        do {
          if (token) await new Promise((resolve) => setTimeout(resolve, 2000));
          if (requestGeneration !== generation.current) return;
          const page = await searchRestaurants({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            radius,
            pageSize: ENV.DEFAULTS.RESULTS_LIMIT,
            pageToken: token,
            keyword: cuisine,
            openNow,
          });
          if (requestGeneration !== generation.current) return;
          token = page.nextPageToken;
          nextPageToken.current = token;
          const batch: Restaurant[] = page.results
            .map(
              (place: any): Restaurant => ({
                id: place.place_id,
                name: place.name,
                image_url:
                  place.image_url ||
                  (place.photos?.[0]
                    ? `${ENV.API.BASE_URL}/photo?maxwidth=400&photoreference=${place.photos[0].photo_reference}`
                    : ""),
                provider_attributions: place.provider_attributions ?? [],
                photo_source_uri: place.photos?.[0]?.source_uri,
                photo_attributions:
                  place.photos?.[0]?.author_attributions ?? [],
                rating: place.rating ?? 0,
                price:
                  place.price_level != null
                    ? "$".repeat(place.price_level)
                    : undefined,
                categories: (place.types ?? []).map((type: string) => ({
                  alias: type,
                  title: type.replace(/_/g, " "),
                })),
                location: {
                  address1: place.vicinity ?? "",
                  city: "",
                  state: "",
                  zip_code: "",
                },
                coordinates: {
                  latitude: place.geometry.location.lat,
                  longitude: place.geometry.location.lng,
                },
                phone: "",
                is_open_now: place.opening_hours?.open_now,
                distance: calculateDistance(
                  location.coords.latitude,
                  location.coords.longitude,
                  place.geometry.location.lat,
                  place.geometry.location.lng,
                ),
              }),
            )
            .filter((restaurant: Restaurant) => {
              if (
                seen.current.has(restaurant.id) ||
                restaurant.rating < rating ||
                (hideHotels && isHotelListing(restaurant.categories)) ||
                (!DEMO_MODE && restaurant.distance * 1609.34 > radius)
              )
                return false;
              if (
                selectedPrices.length &&
                (!restaurant.price ||
                  !selectedPrices.includes(restaurant.price))
              )
                return false;
              seen.current.add(restaurant.id);
              return true;
            });
          if (batch.length) {
            for (const item of batch)
              if (!sourceOrder.current.has(item.id))
                sourceOrder.current.set(item.id, sourceOrder.current.size);
            setRestaurants((previous) =>
              firstPage
                ? sortRestaurants(batch, sortRef.current)
                : [...previous, ...sortRestaurants(batch, sortRef.current)],
            );
            return;
          }
        } while (token);
        setError(
          "No more restaurants match your filters. Try adjusting your filters.",
        );
      } catch (err) {
        if (requestGeneration === generation.current) {
          setError(
            err instanceof Error ? err.message : "Failed to fetch restaurants",
          );
        }
      } finally {
        if (requestGeneration === generation.current) {
          fetching.current = false;
          setLoading(false);
        }
      }
    },
    [enabled, location, radius, rating, prices, cuisine, openNow, hideHotels],
  );

  useEffect(() => {
    const requestGeneration = ++generation.current;
    fetching.current = false;
    seen.current.clear();
    sourceOrder.current.clear();
    nextPageToken.current = undefined;
    setRestaurants([]);
    setResultsKey(searchKey);
    setCurrentIndex(0);
    if (location) void fetchPage(true, requestGeneration);
    return () => {
      generation.current++;
    };
  }, [fetchPage, searchKey]);

  const nextRestaurant = useCallback(() => {
    if (fetching.current || !restaurants.length) return;
    if (currentIndex < restaurants.length - 1) {
      setCurrentIndex((index) => index + 1);
    } else if (nextPageToken.current) {
      setCurrentIndex(restaurants.length);
      void fetchPage(false, generation.current);
    } else {
      setCurrentIndex(restaurants.length);
      setError(
        "You have seen all matching restaurants. Try adjusting your filters.",
      );
    }
  }, [currentIndex, restaurants.length, fetchPage]);

  const previousRestaurant = useCallback(() => {
    if (!fetching.current) {
      setCurrentIndex((index) => Math.max(0, index - 1));
      setError(null);
    }
  }, []);
  const refreshRestaurants = useCallback(() => {
    if (!params?.searchLocation || !location)
      setLocationRetry((version) => version + 1);
    else setRefreshVersion((version) => version + 1);
  }, [location, params?.searchLocation]);
  return {
    restaurants: currentResults,
    currentRestaurant: currentResults[currentIndex],
    loading: enabled && (loading || resultsKey !== searchKey),
    error: resultsKey === searchKey ? error : null,
    nextRestaurant,
    previousRestaurant,
    refreshRestaurants,
    currentIndex: resultsKey === searchKey ? currentIndex : 0,
    total: currentResults.length,
    useDeviceLocation: () => setLocationRetry((version) => version + 1),
  };
};
