import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/AppNavigator";
import { useAuth } from "../contexts/AuthContext";
import { colors, layout } from "../theme";
import {
  socialAction,
  socialSnapshot,
  reviewMetrics,
  Scores,
  SocialProfile,
} from "../services/social";
type Props = NativeStackScreenProps<RootStackParamList, "Friends">;
const blankScores = (): Scores => ({
  ambiance: null,
  service: null,
  food_quality: null,
  value_for_money: null,
  overall: null,
});
export default function FriendsScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const owner = user?.id;
  const activeOwner = useRef(owner);
  activeOwner.current = owner;
  const [snapshot, setData] = useState<Awaited<
    ReturnType<typeof socialSnapshot>
  > | null>(null);
  const [dataOwner, setDataOwner] = useState<string | undefined>();
  const data = dataOwner === owner ? snapshot : null;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [handle, setHandle] = useState(""),
    [name, setName] = useState(""),
    [query, setQuery] = useState(""),
    [found, setFound] = useState<SocialProfile | null>(null);
  const [scores, setScores] = useState<Scores>(blankScores),
    [label, setLabel] = useState(""),
    [date, setDate] = useState(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }),
    [share, setShare] = useState(false);
  const lock = useRef(false);
  const visit = route.params?.placeId;
  const load = useCallback(async () => {
    if (!owner) return;
    try {
      const next = await socialSnapshot(owner);
      if (activeOwner.current === owner) {
        setData(next);
        setDataOwner(owner);
        setError("");
      }
    } catch (e) {
      if (activeOwner.current === owner)
        setError(e instanceof Error ? e.message : "Could not load Friends.");
    }
  }, [owner]);
  useEffect(() => {
    setData(null);
    setFound(null);
    setMessage("");
    setError("");
    setHandle("");
    setName(user?.username ?? "");
    setScores(blankScores());
    setLabel("");
    setShare(false);
  }, [owner]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const act = async (
    action: string,
    args: Record<string, any>,
    success: string,
  ) => {
    if (!owner || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await socialAction(owner, action, args);
      if (activeOwner.current !== owner) return;
      if (action === "find") setFound(result?.[0] ?? null);
      if (action === "visit") {
        navigation.setParams({ placeId: undefined });
        setScores(blankScores());
        setLabel("");
        setShare(false);
      }
      setMessage(success);
      setError("");
      await load();
    } catch (e) {
      if (activeOwner.current === owner)
        setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const button = (title: string, onPress: () => void, primary = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={
        primary ? layout.primary : { paddingVertical: 12, paddingHorizontal: 8 }
      }
    >
      <Text
        style={
          primary
            ? layout.primaryText
            : { color: colors.green, fontWeight: "700" }
        }
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
  const input = (title: string, value: string, set: (s: string) => void) => (
    <TextInput
      accessibilityLabel={title}
      placeholder={title}
      placeholderTextColor={colors.muted}
      value={value}
      onChangeText={set}
      style={layout.input}
      autoCapitalize="none"
      maxLength={title === "Restaurant name" ? 120 : 40}
    />
  );
  const me = data?.profiles.find((p) => p.user_id === owner);
  const person = (id: string) =>
    data?.profiles.find((p) => p.user_id === id)?.display_name ?? "Friend";
  const confirm = (title: string, run: () => void) =>
    Alert.alert(title, undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", onPress: run },
    ]);
  return (
    <SafeAreaView style={layout.screen}>
      <ScrollView
        contentContainerStyle={[layout.content, { paddingVertical: 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {button("Back", () => navigation.goBack())}
        <Text style={layout.title}>Your food circle.</Text>
        <Text style={layout.subtitle}>
          Private friends. Meals shared by choice. Flavor Finder ratings are
          personal opinions, separate from Google ratings.
        </Text>
        {!!error && (
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: colors.accent, marginVertical: 12 }}
          >
            {error}
          </Text>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={layout.subtitle}>
            {message}
          </Text>
        )}
        {busy && <ActivityIndicator />}
        {!owner ? (
          button(
            "Sign in to use Friends",
            () => navigation.navigate("Login"),
            true,
          )
        ) : !data ? (
          <>{button("Retry loading Friends", () => void load())}</>
        ) : (
          <>
            {!me ? (
              <>
                <Text style={layout.title}>Choose your profile</Text>
                {input("Unique handle", handle, setHandle)}
                {input("Display name", name, setName)}
                <Text style={layout.subtitle}>
                  Only accepted friends see your meals. People can find your
                  handle and display name by searching your exact handle. Your
                  email is never shown.
                </Text>
                {button(
                  "Create private profile",
                  () =>
                    void act("profile", { handle, name }, "Profile created."),
                  true,
                )}
              </>
            ) : (
              <>
                <Text style={layout.subtitle}>
                  @{me.handle} · {me.display_name}
                </Text>
                {visit && (
                  <View style={{ paddingVertical: 20 }}>
                    <Text style={layout.title}>I ate here</Text>
                    <Text style={layout.subtitle}>
                      Enter your own restaurant label. Ratings are optional; you
                      can log a visit without reviewing it.
                    </Text>
                    {input("Restaurant name", label, setLabel)}
                    {input("Visit date (YYYY-MM-DD)", date, setDate)}
                    {reviewMetrics.map(([key, title]) => (
                      <View key={key} style={{ marginVertical: 10 }}>
                        <Text style={layout.subtitle}>{title}</Text>
                        <View
                          style={{ flexDirection: "row", flexWrap: "wrap" }}
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <TouchableOpacity
                              key={n}
                              accessibilityRole="button"
                              accessibilityLabel={`${title}: ${n} out of 5`}
                              accessibilityState={{
                                selected: scores[key] === n,
                              }}
                              onPress={() =>
                                setScores({
                                  ...scores,
                                  [key]: scores[key] === n ? null : n,
                                })
                              }
                              style={{
                                padding: 14,
                                backgroundColor:
                                  scores[key] === n
                                    ? colors.soft
                                    : colors.paper,
                              }}
                            >
                              <Text style={{ color: colors.ink }}>{n} ★</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ))}
                    <Text style={layout.subtitle}>
                      Share this visit and ratings with accepted friends
                    </Text>
                    <Switch
                      accessibilityLabel="Share visit with friends"
                      value={share}
                      onValueChange={setShare}
                    />
                    <Text style={layout.subtitle}>
                      Off keeps it private. No automatic location sharing.
                    </Text>
                    {button(
                      "Save my visit",
                      () => {
                        if (
                          !label.trim() ||
                          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                          !Number.isFinite(Date.parse(date)) ||
                          new Date(date).toISOString().slice(0, 10) !== date
                        ) {
                          setError(
                            "Enter a restaurant name and valid YYYY-MM-DD date.",
                          );
                          return;
                        }
                        void act(
                          "visit",
                          {
                            place_id: visit,
                            place_label: label,
                            visited_on: date,
                            share_with_friends: share,
                            ...scores,
                          },
                          "Visit saved.",
                        );
                      },
                      true,
                    )}
                    {button("Cancel visit", () =>
                      navigation.setParams({ placeId: undefined }),
                    )}
                  </View>
                )}
                <Text style={[layout.title, { fontSize: 22, marginTop: 24 }]}>
                  Find a friend
                </Text>
                {input("Exact friend handle", query, setQuery)}
                {button("Search handle", () => {
                  setFound(null);
                  void act("find", { handle: query }, "Search complete.");
                })}
                {found && found.user_id !== owner && (
                  <View>
                    <Text style={layout.subtitle}>
                      {found.display_name} · @{found.handle}
                    </Text>
                    {!data.friendships.some((f) =>
                      [f.requester, f.recipient].includes(found.user_id),
                    ) &&
                      button(
                        "Send friend request",
                        () =>
                          void act(
                            "request",
                            { id: found.user_id },
                            "Friend request sent.",
                          ),
                      )}
                  </View>
                )}
                <Text style={[layout.title, { fontSize: 22, marginTop: 24 }]}>
                  Friends & requests
                </Text>
                {data.friendships
                  .filter(
                    (f) =>
                      !data.blocked.includes(
                        f.requester === owner ? f.recipient : f.requester,
                      ),
                  )
                  .map((f) => {
                    const other =
                      f.requester === owner ? f.recipient : f.requester;
                    return (
                      <View
                        key={f.requester + f.recipient}
                        style={{
                          paddingVertical: 12,
                          borderBottomWidth: 1,
                          borderColor: colors.border,
                        }}
                      >
                        <Text style={layout.subtitle}>
                          {person(other)} ·{" "}
                          {f.accepted
                            ? "Friends"
                            : f.requester === owner
                              ? "Request sent"
                              : "Incoming request"}
                        </Text>
                        {!f.accepted &&
                          f.recipient === owner &&
                          button(
                            "Accept request",
                            () =>
                              void act(
                                "accept",
                                { id: other },
                                "Friend added.",
                              ),
                          )}
                        {button(
                          f.accepted
                            ? "Remove friend"
                            : f.requester === owner
                              ? "Cancel request"
                              : "Decline request",
                          () => void act("remove", f, "Connection removed."),
                        )}
                        {button("Block user", () =>
                          confirm(
                            "Block this person?",
                            () =>
                              void act("block", { id: other }, "User blocked."),
                          ),
                        )}
                      </View>
                    );
                  })}
                <Text style={[layout.title, { fontSize: 22, marginTop: 24 }]}>
                  Meals & reviews
                </Text>
                <Text style={layout.subtitle}>
                  Your visits and meals shared by accepted friends. Latest 50
                  visits.
                </Text>
                {button("Refresh", () => void load())}
                {data.visits.length === 0 && (
                  <Text style={layout.subtitle}>
                    Open a restaurant and tap “I ate here” to log your first
                    meal.
                  </Text>
                )}
                {data.visits.map((v) => (
                  <View
                    key={v.id}
                    style={{
                      backgroundColor: colors.paper,
                      borderRadius: 16,
                      padding: 16,
                      marginVertical: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontWeight: "700",
                        fontSize: 18,
                        color: colors.ink,
                      }}
                    >
                      {v.place_label}
                    </Text>
                    <Text style={layout.subtitle}>
                      {v.user_id === owner ? "You" : person(v.user_id)} ·{" "}
                      {v.visited_on}
                      {v.user_id === owner
                        ? v.share_with_friends
                          ? " · Friends"
                          : " · Only you"
                        : ""}
                    </Text>
                    {reviewMetrics.map(
                      ([key, title]) =>
                        v[key] !== null && (
                          <Text key={key} style={layout.subtitle}>
                            {title}: {v[key]}/5
                          </Text>
                        ),
                    )}
                    {button("View restaurant", () =>
                      navigation.navigate("RestaurantDetail", {
                        id: v.place_id,
                      }),
                    )}
                    {v.user_id === owner ? (
                      <>
                        {v.share_with_friends &&
                          button(
                            "Make private",
                            () =>
                              void act(
                                "hideVisit",
                                { id: v.id },
                                "Visit is now private.",
                              ),
                          )}
                        {button("Delete visit & ratings", () =>
                          confirm(
                            "Delete this visit and its ratings?",
                            () =>
                              void act(
                                "deleteVisit",
                                { id: v.id },
                                "Visit deleted.",
                              ),
                          ),
                        )}
                      </>
                    ) : (
                      <>
                        {button("Report this visit", () =>
                          confirm(
                            "Report this visit for review?",
                            () =>
                              void act(
                                "report",
                                {
                                  id: v.id,
                                  user_id: v.user_id,
                                  reason:
                                    "Inappropriate or misleading visit or ratings",
                                },
                                "Report received.",
                              ),
                          ),
                        )}
                        {button("Block user", () =>
                          confirm(
                            "Block this person?",
                            () =>
                              void act(
                                "block",
                                { id: v.user_id },
                                "User blocked.",
                              ),
                          ),
                        )}
                      </>
                    )}
                  </View>
                ))}
                {!!data.blocked.length && (
                  <Text style={layout.title}>Blocked users</Text>
                )}
                {data.blocked.map((id) => (
                  <View key={id}>
                    {button(
                      "Unblock user",
                      () => void act("unblock", { id }, "User unblocked."),
                    )}
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
