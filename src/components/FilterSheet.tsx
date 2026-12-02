import React, { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  StyleSheet,
} from "react-native";
import { cuisineOptions } from "../config/cuisines";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, layout } from "../theme";
import {
  Preferences,
  defaultPreferences,
  restaurantSortOptions,
} from "../contexts/LibraryContext";
export function FilterSheet({
  visible,
  value,
  onClose,
  onApply,
}: {
  visible: boolean;
  value: Preferences;
  onClose: () => void;
  onApply: (p: Preferences) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft({ ...value, price: [...value.price] });
  }, [visible, value]);
  const chips = (
    items: { label: string; selected: boolean; action: () => void }[],
  ) => (
    <View style={styles.chips}>
      {items.map((item) => (
        <TouchableOpacity
          key={item.label}
          accessibilityRole="button"
          accessibilityState={{ selected: item.selected }}
          onPress={item.action}
          style={[styles.chip, item.selected && styles.selected]}
        >
          <Text
            style={{
              color: item.selected ? "#fff" : colors.ink,
              fontWeight: "600",
            }}
          >
            {item.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          accessibilityLabel="Close filters"
        />
        <View
          style={styles.sheet}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
        >
          <View
            style={[
              layout.row,
              { justifyContent: "space-between", marginBottom: 18 },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[layout.title, { fontSize: 25, flex: 1, marginRight: 8 }]}
            >
              Make it your kind of place.
            </Text>
            <TouchableOpacity
              onPress={onClose}
              accessibilityLabel="Close filters"
              accessibilityRole="button"
              style={{ padding: 12, minWidth: 48, minHeight: 48 }}
            >
              <Ionicons name="close" size={24} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.label}>SORT RESULTS</Text>
            {chips(
              restaurantSortOptions.map((option) => ({
                label: option.label,
                selected: (draft.sort ?? "distance") === option.value,
                action: () => setDraft({ ...draft, sort: option.value }),
              })),
            )}
            <Text style={[layout.subtitle, { fontSize: 12 }]}>
              Sorts loaded results. More results are sorted as each page loads.
            </Text>
            <Text style={styles.label}>CUISINE</Text>
            {chips(
              cuisineOptions.map((cuisine) => ({
                label: cuisine.label,
                selected: draft.cuisine === cuisine.value,
                action: () => setDraft({ ...draft, cuisine: cuisine.value }),
              })),
            )}
            <Text style={styles.label}>HOW FAR?</Text>
            {chips(
              [1, 5, 10, 15].map((miles) => ({
                label: `${miles} mi`,
                selected: Math.abs(draft.radius - miles * 1609.34) < 2,
                action: () =>
                  setDraft({ ...draft, radius: Math.round(miles * 1609.34) }),
              })),
            )}
            <Text style={styles.label}>PRICE RANGE</Text>
            {chips(
              ["$", "$$", "$$$", "$$$$"].map((price) => ({
                label: price,
                selected: draft.price.includes(price),
                action: () =>
                  setDraft({
                    ...draft,
                    price: draft.price.includes(price)
                      ? draft.price.filter((p) => p !== price)
                      : [...draft.price, price],
                  }),
              })),
            )}
            <Text style={layout.subtitle}>
              Leave all prices unselected to explore every budget.
            </Text>
            <Text style={styles.label}>MINIMUM RATING</Text>
            {chips(
              [0, 3.5, 4, 4.5].map((rating) => ({
                label: rating ? `${rating}+ ★` : "Any rating",
                selected: draft.rating === rating,
                action: () => setDraft({ ...draft, rating }),
              })),
            )}
            <View
              style={[
                layout.row,
                { justifyContent: "space-between", paddingVertical: 24 },
              ]}
            >
              <Text
                style={{ color: colors.ink, fontSize: 16, fontWeight: "600" }}
              >
                Open right now
              </Text>
              <Switch
                accessibilityLabel="Only restaurants open now"
                value={draft.openNow}
                onValueChange={(openNow) => setDraft({ ...draft, openNow })}
                trackColor={{ true: colors.green }}
              />
            </View>
            <View
              style={[
                layout.row,
                { justifyContent: "space-between", paddingVertical: 12 },
              ]}
            >
              <Text
                style={{ color: colors.ink, fontSize: 16, fontWeight: "600" }}
              >
                Hide hotel listings
              </Text>
              <Switch
                accessibilityLabel="Hide hotel listings"
                value={draft.hideHotels ?? false}
                onValueChange={(hideHotels) =>
                  setDraft({ ...draft, hideHotels })
                }
                trackColor={{ true: colors.green }}
              />
            </View>
            <Text style={[layout.subtitle, { fontSize: 12, marginBottom: 20 }]}>
              Hides places marked as hotels or lodging. Restaurants listed
              separately inside hotels may still appear.
            </Text>
          </ScrollView>
          <TouchableOpacity
            style={layout.primary}
            accessibilityRole="button"
            onPress={() => onApply(draft)}
          >
            <Text style={layout.primaryText}>Find my flavor</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setDraft(defaultPreferences)}
            style={{ padding: 16, alignItems: "center" }}
          >
            <Text style={{ color: colors.muted }}>Reset filters</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#20382E66",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 24,
    maxHeight: "90%",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  label: {
    fontSize: 11,
    letterSpacing: 1.6,
    fontWeight: "700",
    color: colors.muted,
    marginTop: 20,
    marginBottom: 12,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
});
