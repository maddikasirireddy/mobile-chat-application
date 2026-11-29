// frontend/src/screens/ChatListScreen.js — Main conversation list screen
import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  AppState,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ChatItem from "../components/ChatItem";
import { fetchChats } from "../api/chatApi";
import { getCachedChats, saveCachedChats } from "../storage/chatStorage";
import { triggerHaptic, getActiveChatId } from "../services/notificationService";
import {
  connectWebSocket,
  subscribeWsMessages,
  subscribeWsStatus,
} from "../services/wsService";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ChatListScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [chats, setChats] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  // Load conversations from server with offline cache fallback
  const loadChats = useCallback(async (isPullToRefresh = false) => {
    if (isPullToRefresh) {
      setRefreshing(true);
    }
    setErrorMessage(null);

    try {
      const serverChats = await fetchChats();
      setChats(serverChats);
      setIsOffline(false);
      // Persist to local AsyncStorage cache
      await saveCachedChats(serverChats);
    } catch (err) {
      console.warn("Could not reach backend, loading cached conversations:", err.message);
      setIsOffline(true);
      setErrorMessage("Could not connect to server. Showing cached chats.");
      const cached = await getCachedChats();
      if (cached && cached.length > 0) {
        setChats(cached);
      }
    } finally {
      setLoading(false);
      if (isPullToRefresh) {
        setRefreshing(false);
      }
    }
  }, []);

  // Fetch when screen mounts, comes into focus, or returns from background
  useEffect(() => {
    // Load cached conversations immediately so offline mode renders without delay
    getCachedChats().then((cached) => {
      if (cached && cached.length > 0) {
        setChats((prev) => (prev.length === 0 ? cached : prev));
        setLoading(false);
      }
    });

    loadChats();
    connectWebSocket();

    const unsubscribeFocus = navigation.addListener("focus", () => {
      loadChats();
    });

    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        loadChats();
      }
    });

    const unsubWsStatus = subscribeWsStatus((isOpen) => {
      if (isOpen) {
        loadChats();
      }
    });

    const unsubWsMessages = subscribeWsMessages((data) => {
      if (data.type === "message" && data.message) {
        const incomingChatId = Number(data.chatId);
        const msg = data.message;
        const isFromMe = msg.sender === "me";
        const isCurrentlyActive = getActiveChatId() === incomingChatId;

        setChats((prev) => {
          const idx = prev.findIndex((c) => Number(c.id) === incomingChatId);
          if (idx === -1) return prev;

          const existing = prev[idx];
          const updatedChat = {
            ...existing,
            lastMessage: msg.type === "image" ? "📷 Photo" : msg.text || "",
            lastType: msg.type || "text",
            lastTime: msg.time || existing.lastTime,
            lastSender: msg.sender,
            unreadCount:
              !isFromMe && !isCurrentlyActive
                ? (existing.unreadCount || 0) + 1
                : existing.unreadCount,
          };

          const remaining = prev.filter((_, i) => i !== idx);
          const next = [updatedChat, ...remaining];
          saveCachedChats(next);
          return next;
        });
      }
    });

    return () => {
      unsubscribeFocus();
      sub.remove();
      unsubWsStatus();
      unsubWsMessages();
    };
  }, [navigation, loadChats]);

  // Search filter
  const filteredChats = useMemo(() => {
    if (!searchQuery.trim()) return chats;
    const q = searchQuery.toLowerCase().trim();
    return chats.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.lastMessage && c.lastMessage.toLowerCase().includes(q))
    );
  }, [chats, searchQuery]);

  const handleSelectChat = (item) => {
    navigation.navigate("IndividualChat", {
      chatId: item.id,
      name: item.name,
      avatar: item.avatar,
      isSimulated: item.isSimulated,
    });
  };

  return (
    <View style={styles.container}>
      {/* Header Bar */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle}>Messages</Text>
          <View style={styles.connectionBadge}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOffline ? "#f59e0b" : "#10b981" },
              ]}
            />
            <Text style={styles.statusText}>
              {isOffline ? "Offline" : "Connected"}
            </Text>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#94a3b8" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search conversations..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#94a3b8" />
            </Pressable>
          )}
        </View>
      </View>

      {/* Offline Alert Banner */}
      {isOffline && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline" size={16} color="#b45309" />
          <Text style={styles.offlineBannerText}>
            Server unreachable. Showing offline cached chats.
          </Text>
        </View>
      )}

      {/* Main Content States */}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#1f7aec" />
          <Text style={styles.loadingText}>Loading conversations...</Text>
        </View>
      ) : filteredChats.length === 0 ? (
        <View style={styles.centered}>
          <Ionicons name="chatbubbles-outline" size={56} color="#cbd5e1" />
          <Text style={styles.emptyTitle}>No conversations found</Text>
          <Text style={styles.emptySubtitle}>
            {searchQuery
              ? "Try searching for a different name or message keyword."
              : "Pull down to refresh or check your server connection."}
          </Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => {
              triggerHaptic.light();
              loadChats(true);
            }}
          >
            <Text style={styles.retryButtonText}>Refresh Chats</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredChats}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ChatItem chat={item} onPress={handleSelectChat} />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadChats(true)}
              colors={["#1f7aec"]}
              tintColor="#1f7aec"
            />
          }
          contentContainerStyle={styles.listContent}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  header: {
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: "#ffffff",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7eb",
  },
  headerTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.5,
  },
  connectionBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: "#0f172a",
    paddingVertical: 0,
  },
  offlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fef3c7",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  offlineBannerText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#92400e",
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748b",
  },
  emptyTitle: {
    marginTop: 16,
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
  },
  emptySubtitle: {
    marginTop: 6,
    fontSize: 13,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 18,
  },
  retryButton: {
    marginTop: 18,
    backgroundColor: "#1f7aec",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryButtonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 13,
  },
  listContent: {
    paddingBottom: 20,
  },
});
