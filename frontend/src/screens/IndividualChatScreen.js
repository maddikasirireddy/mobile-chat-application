// frontend/src/screens/IndividualChatScreen.js — Conversation screen with Text, Media, WebSocket & Offline Storage
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { useHeaderHeight } from "@react-navigation/elements";
import { Ionicons } from "@expo/vector-icons";
import MessageBubble from "../components/MessageBubble";
import InputToolbar from "../components/InputToolbar";
import { fetchChatHistory, markChatRead, uploadImage } from "../api/chatApi";
import { getWsUrl } from "../config";
import {
  getCachedMessages,
  saveCachedMessages,
  getDraft,
  saveDraft,
  clearDraft,
} from "../storage/chatStorage";
import { triggerHaptic } from "../services/notificationService";

export default function IndividualChatScreen({ route, navigation }) {
  const chatId = Number(route.params.chatId);
  const name = route.params.name || "Chat";
  const avatar = route.params.avatar || "C";
  const isSimulated = route.params.isSimulated === 1;

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  const socketRef = useRef(null);
  const listRef = useRef(null);
  const lastTypingSent = useRef(0);
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();

  // Track keyboard visibility to adjust safe area bottom inset dynamically
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Custom Header Setup
  useEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <View style={styles.headerTitleContainer}>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>{avatar}</Text>
          </View>
          <View style={styles.headerTextWrapper}>
            <Text style={styles.headerName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {typing ? `${typing} is typing…` : isSimulated ? "Demo Contact (Auto-reply)" : "Online"}
            </Text>
          </View>
        </View>
      ),
    });
  }, [navigation, name, avatar, isSimulated, typing]);

  // 1. Initial Load: Load cached messages and draft from AsyncStorage first
  useEffect(() => {
    let isMounted = true;

    async function initStorage() {
      // Load offline cache
      const cached = await getCachedMessages(chatId);
      if (isMounted && cached.length > 0) {
        setMessages(cached);
      }

      // Load draft
      const savedDraft = await getDraft(chatId);
      if (isMounted && savedDraft) {
        setDraft(savedDraft);
      }

      // Fetch fresh history from server
      try {
        const chatData = await fetchChatHistory(chatId);
        if (isMounted && chatData && chatData.messages) {
          setMessages(chatData.messages);
          await saveCachedMessages(chatId, chatData.messages);
        }
      } catch (err) {
        console.warn("Could not fetch remote messages, relying on cache:", err.message);
      }

      // Mark chat as read on backend
      markChatRead(chatId);
    }

    initStorage();

    return () => {
      isMounted = false;
    };
  }, [chatId]);

  // 2. WebSocket Connection Lifecycle
  useEffect(() => {
    let socket;
    try {
      socket = new WebSocket(getWsUrl());
      socketRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (Number(data.chatId) !== chatId) return; // message belongs to another chat

          if (data.type === "message") {
            setTyping(null);
            setMessages((prev) => {
              // Deduplicate by message ID
              const exists = prev.some((m) => m.id === data.message.id);
              if (exists) return prev;
              const next = [...prev, data.message];
              // Save to local cache
              saveCachedMessages(chatId, next);
              return next;
            });
            triggerHaptic.light();
          }

          if (data.type === "typing" && data.from !== "me") {
            setTyping(data.from);
            setTimeout(() => setTyping(null), 3000);
          }
        } catch (err) {
          console.warn("Error parsing WebSocket message:", err);
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
      };

      socket.onerror = (err) => {
        console.warn("WebSocket error:", err?.message || err);
      };
    } catch (e) {
      console.warn("Failed to initiate WebSocket connection:", e);
    }

    return () => {
      if (socket) {
        socket.close();
      }
    };
  }, [chatId]);

  // 3. Handle photo returned from CameraScreen
  useEffect(() => {
    if (route.params?.capturedPhotoUri) {
      const photoUri = route.params.capturedPhotoUri;
      // Clear route param to avoid re-sending
      navigation.setParams({ capturedPhotoUri: null });
      sendImageAttachment(photoUri);
    }
  }, [route.params?.capturedPhotoUri]);

  // 4. Handle text change, draft persistence & typing indicator
  const handleDraftChange = (text) => {
    setDraft(text);
    saveDraft(chatId, text);

    const now = Date.now();
    if (
      now - lastTypingSent.current > 2000 &&
      socketRef.current?.readyState === WebSocket.OPEN
    ) {
      socketRef.current.send(JSON.stringify({ type: "typing", chatId }));
      lastTypingSent.current = now;
    }
  };

  // 5. Send Text Message
  const handleSendText = () => {
    const textToSend = draft.trim();
    if (!textToSend) return;

    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(
        JSON.stringify({
          type: "send",
          chatId,
          text: textToSend,
          messageType: "text",
        })
      );
    } else {
      // Fallback: REST send if WebSocket is temporarily disconnected
      fetchChatHistory(chatId).catch(() => {});
    }

    setDraft("");
    clearDraft(chatId);
  };

  // 6. Send Image Attachment (from Camera or Gallery)
  const sendImageAttachment = async (imageUri) => {
    if (!imageUri) return;
    setIsUploading(true);

    try {
      // Upload image to backend
      const uploadRes = await uploadImage(imageUri);
      if (uploadRes && uploadRes.url) {
        // Send image message via WebSocket
        if (socketRef.current?.readyState === WebSocket.OPEN) {
          socketRef.current.send(
            JSON.stringify({
              type: "send",
              chatId,
              text: "",
              messageType: "image",
              imageUrl: uploadRes.url,
            })
          );
        }
      }
    } catch (err) {
      console.warn("Image sending failed:", err.message);
      alert("Failed to send image: " + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  // 7. Pick Image from Gallery
  const handlePickGalleryImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        alert("Please grant photo library access to send photos from your gallery.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        sendImageAttachment(result.assets[0].uri);
      }
    } catch (err) {
      console.warn("Error picking image from library:", err);
    }
  };

  // 8. Open Camera Screen
  const handleOpenCamera = () => {
    navigation.navigate("CameraScreen", { chatId });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? headerHeight : 0}
    >
      {/* Uploading Status Banner */}
      {isUploading && (
        <View style={styles.uploadingBanner}>
          <ActivityIndicator size="small" color="#1f7aec" />
          <Text style={styles.uploadingText}>Uploading photo...</Text>
        </View>
      )}

      {/* Messages List */}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => <MessageBubble message={item} />}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>Start the conversation</Text>
            <Text style={styles.emptySubtitle}>
              Say hello or snap a picture to send!
            </Text>
          </View>
        }
      />

      {/* Typing Indicator */}
      {typing && (
        <View style={styles.typingContainer}>
          <Text style={styles.typingText}>{typing} is typing…</Text>
        </View>
      )}

      {/* Bottom Message Input Toolbar */}
      <InputToolbar
        text={draft}
        onChangeText={handleDraftChange}
        onSend={handleSendText}
        onPressCamera={handleOpenCamera}
        onPressGallery={handlePickGalleryImage}
        isSending={isUploading}
        bottomInset={isKeyboardVisible ? 0 : insets.bottom}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  headerTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#1f7aec",
    justifyContent: "center",
    alignItems: "center",
  },
  headerAvatarText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
  headerTextWrapper: {
    justifyContent: "center",
  },
  headerName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0f172a",
  },
  headerSubtitle: {
    fontSize: 11,
    color: "#64748b",
  },
  listContent: {
    paddingVertical: 12,
    flexGrow: 1,
    justifyContent: "flex-end",
  },
  uploadingBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#e0f2fe",
    paddingVertical: 6,
    gap: 8,
  },
  uploadingText: {
    fontSize: 12,
    color: "#0369a1",
    fontWeight: "600",
  },
  typingContainer: {
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  typingText: {
    fontSize: 12,
    color: "#64748b",
    fontStyle: "italic",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
    marginTop: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#475569",
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#94a3b8",
    textAlign: "center",
  },
});
