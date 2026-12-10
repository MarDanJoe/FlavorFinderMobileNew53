import { createClient } from "@supabase/supabase-js";
import { supabase } from "./supabase";
export const reviewMetrics = [
  ["ambiance", "Ambiance"],
  ["service", "Service"],
  ["food_quality", "Food quality"],
  ["value_for_money", "Value for money"],
  ["overall", "Overall experience"],
] as const;
export type Scores = Record<(typeof reviewMetrics)[number][0], number | null>;
export type SocialProfile = {
  user_id: string;
  handle: string;
  display_name: string;
};
export type DiningVisit = Scores & {
  id: string;
  user_id: string;
  place_id: string;
  place_label: string;
  visited_on: string;
  share_with_friends: boolean;
};
export type Friendship = {
  requester: string;
  recipient: string;
  accepted: boolean;
};
async function client(owner: string) {
  if (!supabase) throw new Error("Friends are not connected yet.");
  const session = await supabase.auth.getSession();
  const token = session.data.session?.access_token;
  if (!token) throw new Error("Please sign in to use Friends.");
  const { data, error } = await supabase.auth.getUser(token);
  if (error || data.user?.id !== owner || data.user.is_anonymous)
    throw new Error("Please sign in to use Friends.");
  return createClient(
    process.env.EXPO_PUBLIC_SUPABASE_URL!,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}
export async function socialSnapshot(owner: string) {
  const c = await client(owner);
  const results = await Promise.all([
    c.from("social_profiles").select("user_id,handle,display_name"),
    c.from("friendships").select("requester,recipient,accepted"),
    c
      .from("dining_visits")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    c.from("social_blocks").select("blocked"),
  ]);
  for (const r of results)
    if (r.error) throw new Error("Friends could not load. Please try again.");
  return {
    profiles: results[0].data as SocialProfile[],
    friendships: results[1].data as Friendship[],
    visits: results[2].data as DiningVisit[],
    blocked: (results[3].data ?? []).map((r) => r.blocked as string),
  };
}
export async function socialAction(
  owner: string,
  action: string,
  args: Record<string, any>,
) {
  const c = await client(owner);
  let result;
  switch (action) {
    case "profile":
      result = await c.from("social_profiles").upsert({
        user_id: owner,
        handle: args.handle.trim().toLowerCase(),
        display_name: args.name.trim(),
      });
      break;
    case "find":
      result = await c.rpc("find_social_profile", {
        query_handle: args.handle,
      });
      break;
    case "request":
      result = await c
        .from("friendships")
        .insert({ requester: owner, recipient: args.id });
      break;
    case "accept":
      result = await c
        .from("friendships")
        .update({ accepted: true })
        .eq("requester", args.id)
        .eq("recipient", owner);
      break;
    case "remove":
      result = await c
        .from("friendships")
        .delete()
        .eq("requester", args.requester)
        .eq("recipient", args.recipient);
      break;
    case "block":
      result = await c
        .from("social_blocks")
        .insert({ blocker: owner, blocked: args.id });
      break;
    case "unblock":
      result = await c
        .from("social_blocks")
        .delete()
        .eq("blocker", owner)
        .eq("blocked", args.id);
      break;
    case "visit": {
      const scores = Object.fromEntries(
        reviewMetrics.map(([key]) => [key, args[key] ?? null]),
      );
      if (
        Object.values(scores).some(
          (v) => v !== null && (!Number.isInteger(v) || v < 1 || v > 5),
        )
      )
        throw new Error("Choose ratings from 1 to 5.");
      result = await c.from("dining_visits").insert({
        user_id: owner,
        place_id: args.place_id,
        place_label: args.place_label.trim(),
        visited_on: args.visited_on,
        share_with_friends: args.share_with_friends === true,
        ...scores,
      });
      break;
    }
    case "deleteVisit":
      result = await c
        .from("dining_visits")
        .delete()
        .eq("id", args.id)
        .eq("user_id", owner);
      break;
    case "hideVisit":
      result = await c
        .from("dining_visits")
        .update({ share_with_friends: false })
        .eq("id", args.id)
        .eq("user_id", owner);
      break;
    case "report":
      result = await c.from("social_reports").insert({
        reporter: owner,
        visit_id: args.id,
        reported_user: args.user_id,
        reason: args.reason,
      });
      break;
    default:
      throw new Error("Unknown action.");
  }
  if (result.error)
    throw new Error(
      action === "profile"
        ? "That handle may be taken. Use 3–24 lowercase letters, numbers or underscores."
        : "Could not save this change. Please retry.",
    );
  return result.data;
}
