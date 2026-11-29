// frontend/src/components/ChatItem.js — Polished conversation item for ChatList
import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { triggerHaptic } from "../services/notificationService";

const AVATAR_COLORS = [
  "#1f7aec", "#0ea5e9", "#10b981", "#8b5cf6",
  "#f59e0b", "#ec4899", "#6366f1", "#14b8a6"
];

function getAvatarColor(name = "") {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index];
}

export default function ChatItem({ chat, onPress }) {
  const avatarColor = getAvatarColor(chat.name);
  const isImage = chat.lastType === "image";
  const previewText = isImage ? "📷 Photo" : (chat.lastMessage || "No messages yet");

  const handlePress = () => {
    triggerHaptic.light();
    onPress(chat);
  };

  return (
    <Pressable
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
      onPress={handlePress}
      android_ripple={{ color: "#e2e8f0" }}
    >
      {/* Contact Avatar */}
      <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
        <Text style={styles.avatarText}>{chat.avatar}</Text>
      </View>

      {/* Middle: Name & Last message */}
      <View style={styles.middle}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {chat.name}
          </Text>
          {chat.isSimulated === 1 && (
            <View style={styles.demoTag}>
              <Text style={styles.demoTagText}>Demo</Text>
            </View>
          )}
        </View>

        <Text
          style={[styles.lastMessage, chat.unreadCount > 0 && styles.unreadMessageText]}
          numberOfLines={1}
        >
          {previewText}
        </Text>
      </View>

      {/* Right: Timestamp & Unread Badge */}
      <View style={styles.right}>
        <Text style={[styles.time, chat.unreadCount > 0 && styles.unreadTimeText]}>
          {chat.lastTime || ""}
        </Text>

        {chat.unreadCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {chat.unreadCount > 99 ? "99+" : chat.unreadCount}
            </Text>
          </View>
        ) : (
          <View style={styles.badgePlaceholder} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "#ffffff",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7eb",
  },
  pressed: {
    backgroundColor: "#f1f5f9",
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "700",
  },
  middle: {
    flex: 1,
    justifyContent: "center",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0f172a",
    flexShrink: 1,
  },
  demoTag: {
    backgroundColor: "#e0f2fe",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  demoTagText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#0284c7",
  },
  lastMessage: {
    fontSize: 14,
    color: "#64748b",
    marginTop: 4,
  },
  unreadMessageText: {
    color: "#0f172a",
    fontWeight: "600",
  },
  right: {
    alignItems: "flex-end",
    marginLeft: 10,
    minWidth: 55,
  },
  time: {
    fontSize: 12,
    color: "#94a3b8",
  },
  unreadTimeText: {
    color: "#1f7aec",
    fontWeight: "600",
  },
  badge: {
    marginTop: 6,
    backgroundColor: "#1f7aec",
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  badgeText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "700",
  },
  badgePlaceholder: {
    height: 20,
    marginTop: 6,
  },
});
