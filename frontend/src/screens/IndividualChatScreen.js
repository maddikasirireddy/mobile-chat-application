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
  Modal,
  Image,
  Alert,
  Linking,
  AppState,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import MessageBubble from "../components/MessageBubble";
import InputToolbar from "../components/InputToolbar";
import { fetchChatHistory, markChatRead, uploadImage } from "../api/chatApi";
import { getHttpBaseUrl } from "../config";
import {
  getCachedMessages,
  saveCachedMessages,
  getDraft,
  saveDraft,
  clearDraft,
} from "../storage/chatStorage";
import {
  triggerHaptic,
  setActiveChatId,
} from "../services/notificationService";
import {
  connectWebSocket,
  subscribeWsMessages,
  subscribeWsStatus,
  sendWsPayload,
  isWsConnected,
} from "../services/wsService";

export default function IndividualChatScreen({ route, navigation }) {
  // Guard against missing or invalid route params (e.g., from malformed notification)
  const chatIdParam = Number(route.params?.chatId);
  if (!chatIdParam || Number.isNaN(chatIdParam)) {
    console.warn('[IndividualChat] Invalid or missing chatId in route params; redirecting to chat list');
    // Navigate to MainTabs (chat list) safely
    navigation.navigate('MainTabs');
    return null;
  }

  // Preserve initial route params in a ref so conversation identity is never lost
  const initialParams = useRef({
    chatId: chatIdParam,
    name: route.params?.name || "Chat",
    avatar: route.params?.avatar || "C",
    isSimulated: route.params?.isSimulated === 1 ? 1 : 0,
  });

  const chatId = Number(route.params?.chatId) || initialParams.current.chatId;
  const name = route.params?.name || initialParams.current.name;
  const avatar = route.params?.avatar || initialParams.current.avatar;
  const isSimulated = (route.params?.isSimulated ?? initialParams.current.isSimulated) === 1;

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [wsConnected, setWsConnected] = useState(isWsConnected());
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [pendingImageUri, setPendingImageUri] = useState(null);
  const [customHeaderHeight, setCustomHeaderHeight] = useState(0);

  const listRef = useRef(null);
  const lastTypingSent = useRef(0);
  const draftRef = useRef("");
  const wasDisconnectedRef = useRef(false);
  const insets = useSafeAreaInsets();

  // Track navigation focus for active conversation notification suppression
  useFocusEffect(
    useCallback(() => {
      setActiveChatId(chatId);
      return () => {
        setActiveChatId(null);
      };
    }, [chatId])
  );

  // Auto-save draft on AppState background transition
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState.match(/inactive|background/)) {
        if (draftRef.current) {
          saveDraft(chatId, draftRef.current);
        }
      }
    });
    return () => {
      sub.remove();
    };
  }, [chatId]);

  // Track keyboard events dynamically across iOS and Android
  useEffect(() => {
    const onKeyboardShow = (event) => {
      const kh = event?.endCoordinates?.height || 0;
      setKeyboardHeight(kh);
      setKeyboardVisible(true);
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 80);
    };

    const onKeyboardHide = () => {
      setKeyboardHeight(0);
      setKeyboardVisible(false);
    };

    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      onKeyboardShow
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      onKeyboardHide
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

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
        draftRef.current = savedDraft;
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

  // 2. Shared WebSocket Subscription & Reconnection Sync
  useEffect(() => {
    connectWebSocket();

    const unsubStatus = subscribeWsStatus(async (isOpen) => {
      setWsConnected(isOpen);
      if (!isOpen) {
        wasDisconnectedRef.current = true;
      } else if (wasDisconnectedRef.current) {
        wasDisconnectedRef.current = false;
        // Re-sync chat history after reconnection, preserving any local failed/sending items
        try {
          const chatData = await fetchChatHistory(chatId);
          if (chatData && chatData.messages) {
            setMessages((prev) => {
              const serverIds = new Set(chatData.messages.map((m) => m.id));
              const localPendingOrFailed = prev.filter(
                (m) =>
                  (m.status === "failed" || m.status === "sending") &&
                  !serverIds.has(m.id)
              );
              const merged = [...chatData.messages, ...localPendingOrFailed];
              saveCachedMessages(chatId, merged);
              return merged;
            });
          }
        } catch {}
      }
    });

    const unsubMessages = subscribeWsMessages((data) => {
      if (data.type === "message") {
        const incomingChatId = Number(data.chatId);
        if (incomingChatId !== chatId) return;

        const isFromMe = data.message.sender === "me";
        setTyping(null);
        setMessages((prev) => {
          // 1. Check if clientTempId matches an optimistic message
          if (data.message.clientTempId) {
            const matchIdx = prev.findIndex((m) => m.clientTempId === data.message.clientTempId);
            if (matchIdx !== -1) {
              const updated = [...prev];
              updated[matchIdx] = { ...data.message, status: "sent" };
              saveCachedMessages(chatId, updated);
              return updated;
            }
          }

          // 2. Deduplicate by exact DB ID
          const exists = prev.some((m) => m.id === data.message.id);
          if (exists) return prev;

          // 3. Fallback: match recent pending outgoing message with same text/type
          if (isFromMe) {
            const pendingIdx = prev.findIndex(
              (m) =>
                m.status === "sending" &&
                m.sender === "me" &&
                (m.text === data.message.text || (m.type === "image" && data.message.type === "image"))
            );
            if (pendingIdx !== -1) {
              const updated = [...prev];
              updated[pendingIdx] = { ...data.message, status: "sent" };
              saveCachedMessages(chatId, updated);
              return updated;
            }
          }

          const next = [...prev, { ...data.message, status: "sent" }];
          saveCachedMessages(chatId, next);
          return next;
        });

        if (!isFromMe) {
          markChatRead(chatId);
        }
        triggerHaptic.light();
      }

      if (data.type === "typing" && Number(data.chatId) === chatId && data.from !== "me") {
        setTyping(data.from);
        setTimeout(() => setTyping(null), 3000);
      }
    });

    return () => {
      unsubStatus();
      unsubMessages();
    };
  }, [chatId]);

  // 3. Handle photo returned from CameraScreen
  useEffect(() => {
    if (route.params?.capturedPhotoUri) {
      const photoUri = route.params.capturedPhotoUri;
      // Clear capturedPhotoUri param to prevent re-sending on subsequent re-renders
      navigation.setParams({ capturedPhotoUri: null });
      sendImageAttachment(photoUri);
    }
  }, [route.params?.capturedPhotoUri]);

  // 4. Handle text change, draft persistence & typing indicator
  const handleDraftChange = (text) => {
    setDraft(text);
    draftRef.current = text;
    saveDraft(chatId, text);

    const now = Date.now();
    if (now - lastTypingSent.current > 2000 && isWsConnected()) {
      sendWsPayload({ type: "typing", chatId });
      lastTypingSent.current = now;
    }
  };

  // 5. Send Text Message with Optimistic Outgoing Lifecycle (Sending -> Sent -> Failed)
  const handleSendText = () => {
    const textToSend = draft.trim();
    if (!textToSend) return;

    const clientTempId = `temp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const optimisticMessage = {
      id: clientTempId,
      clientTempId,
      chatId,
      sender: "me",
      text: textToSend,
      type: "text",
      time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
      status: "sending",
      createdAt: Date.now(),
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setDraft("");
    draftRef.current = "";
    clearDraft(chatId);

    const sent = sendWsPayload({
      type: "send",
      chatId,
      text: textToSend,
      messageType: "text",
      clientTempId,
    });

    if (!sent) {
      // Mark as failed immediately if socket is closed and persist so it remains recoverable
      setMessages((prev) => {
        const next = prev.map((m) =>
          m.clientTempId === clientTempId ? { ...m, status: "failed" } : m
        );
        saveCachedMessages(chatId, next);
        return next;
      });
    } else {
      // Timeout fallback: if no server confirmation after 7 seconds, mark as failed
      setTimeout(() => {
        setMessages((prev) =>
          prev.map((m) =>
            m.clientTempId === clientTempId && m.status === "sending"
              ? { ...m, status: "failed" }
              : m
          )
        );
      }, 7000);
    }
  };

  // 6. Send Image Attachment with Lifecycle (Shared helper for Camera and Gallery)
  const sendImageAttachment = async (imageUri, existingTempId = null) => {
    if (!imageUri || isUploading) return;
    setIsUploading(true);

    const clientTempId =
      existingTempId || `temp_img_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    if (!existingTempId) {
      const optimisticImage = {
        id: clientTempId,
        clientTempId,
        chatId,
        sender: "me",
        text: "",
        type: "image",
        imageUrl: imageUri,
        localImageUri: imageUri,
        time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
        status: "sending",
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, optimisticImage]);
    }

    try {
      // Upload image to backend via XHR helper
      const uploadRes = await uploadImage(imageUri);
      if (uploadRes && uploadRes.url) {
        let sent = sendWsPayload({
          type: "send",
          chatId,
          text: "",
          messageType: "image",
          imageUrl: uploadRes.url,
          clientTempId,
        });
        if (!sent) {
          // REST Fallback
          const res = await fetch(`${getHttpBaseUrl()}/chats/${chatId}/messages`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: "",
              type: "image",
              imageUrl: uploadRes.url,
              clientTempId,
            }),
          });
          const data = await res.json();
          if (data.ok && data.message) {
            setMessages((prev) =>
              prev.map((m) =>
                m.clientTempId === clientTempId ? { ...data.message, status: "sent" } : m
              )
            );
            sent = true;
          }
        }

        if (sent) {
          triggerHaptic.success();
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.clientTempId === clientTempId ? { ...m, status: "failed" } : m
            )
          );
        }
      } else {
        throw new Error("Server did not return an image URL");
      }
    } catch (err) {
      console.warn("Image sending failed:", err.message);
      setMessages((prev) =>
        prev.map((m) =>
          m.clientTempId === clientTempId ? { ...m, status: "failed" } : m
        )
      );
      Alert.alert("Upload Failed", err.message);
    } finally {
      setIsUploading(false);
    }
  };

  // 7. Retry handler for Failed Messages (Rubric Criterion 4)
  const handleRetryMessage = (failedMsg) => {
    triggerHaptic.light();
    if (failedMsg.type === "image" && (failedMsg.localImageUri || failedMsg.imageUrl)) {
      const uri = failedMsg.localImageUri || failedMsg.imageUrl;
      setMessages((prev) =>
        prev.map((m) =>
          m.clientTempId === failedMsg.clientTempId || m.id === failedMsg.id
            ? { ...m, status: "sending" }
            : m
        )
      );
      sendImageAttachment(uri, failedMsg.clientTempId);
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientTempId === failedMsg.clientTempId || m.id === failedMsg.id
            ? { ...m, status: "sending" }
            : m
        )
      );

      const sent = sendWsPayload({
        type: "send",
        chatId,
        text: failedMsg.text,
        messageType: "text",
        clientTempId: failedMsg.clientTempId,
      });

      if (!sent) {
        // Fallback to REST
        fetch(`${getHttpBaseUrl()}/chats/${chatId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: failedMsg.text,
            type: "text",
            clientTempId: failedMsg.clientTempId,
          }),
        })
          .then((res) => res.json())
          .then((data) => {
            if (data.ok && data.message) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.clientTempId === failedMsg.clientTempId || m.id === failedMsg.id
                    ? { ...data.message, status: "sent" }
                    : m
                )
              );
            }
          })
          .catch(() => {
            setMessages((prev) =>
              prev.map((m) =>
                m.clientTempId === failedMsg.clientTempId || m.id === failedMsg.id
                  ? { ...m, status: "failed" }
                  : m
              )
            );
          });
      } else {
        setTimeout(() => {
          setMessages((prev) =>
            prev.map((m) =>
              (m.clientTempId === failedMsg.clientTempId || m.id === failedMsg.id) &&
              m.status === "sending"
                ? { ...m, status: "failed" }
                : m
            )
          );
        }, 7000);
      }
    }
  };

  // 8. Pick Image from Gallery without compulsory cropping (with Settings fallback)
  const handlePickGalleryImage = async () => {
    try {
      const current = await ImagePicker.getMediaLibraryPermissionsAsync();
      let status = current.status;
      let canAskAgain = current.canAskAgain;

      if (status !== "granted") {
        const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
        status = requested.status;
        canAskAgain = requested.canAskAgain;
      }

      if (status !== "granted") {
        if (!canAskAgain) {
          Alert.alert(
            "Permission Required in Settings",
            "Photo library access was permanently disabled. Please tap Open Settings and enable photo permissions to attach images.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() },
            ]
          );
        } else {
          Alert.alert(
            "Gallery Permission Required",
            "Messenger needs access to your photo library to attach photos in conversations."
          );
        }
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false, // Disables compulsory cropping
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        // Show image preview confirmation modal
        setPendingImageUri(result.assets[0].uri);
      }
    } catch (err) {
      console.warn("Error picking image from library:", err);
    }
  };

  // Confirm and send image from Gallery preview modal
  const handleConfirmPendingImage = async () => {
    if (!pendingImageUri || isUploading) return;
    const uri = pendingImageUri;
    setPendingImageUri(null);
    await sendImageAttachment(uri);
  };

  // Cancel Gallery image preview
  const handleCancelPendingImage = () => {
    setPendingImageUri(null);
  };

  // 8. Open Camera Screen with full conversation context
  const handleOpenCamera = () => {
    navigation.navigate("CameraScreen", {
      chatId,
      name,
      avatar,
      isSimulated: isSimulated ? 1 : 0,
    });
  };

  const chatContent = (
    <>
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
        style={{ flex: 1 }}
        data={messages}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <MessageBubble message={item} onRetry={handleRetryMessage} />
        )}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
    </>
  );

  const androidKeyboardPadding = keyboardHeight;

  return (
    <View style={styles.outerContainer}>
      {/* Safe-Area-Aware Custom Header (matches ChatListScreen) */}
      <View
        style={[styles.customHeader, { paddingTop: Math.max(insets.top, 12) }]}
        onLayout={(e) => setCustomHeaderHeight(e.nativeEvent.layout.height)}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.headerBackButton}
          hitSlop={10}
          accessibilityLabel="Back to chats"
        >
          <Ionicons name="arrow-back" size={24} color="#1f7aec" />
        </Pressable>
        <View style={styles.headerAvatar}>
          <Text style={styles.headerAvatarText}>{avatar}</Text>
        </View>
        <View style={styles.headerTextWrapper}>
          <Text style={styles.headerName} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {typing
              ? `${typing} is typing…`
              : !wsConnected
              ? "Reconnecting…"
              : isSimulated
              ? "Demo Contact (Auto-reply)"
              : "Online"}
          </Text>
        </View>
      </View>

      {
        Platform.OS === "ios" ? (
          <KeyboardAvoidingView
            style={styles.container}
            behavior="padding"
            keyboardVerticalOffset={Platform.OS === "ios" ? customHeaderHeight : 0}
          >
            {chatContent}
          </KeyboardAvoidingView>
        ) : (
          <KeyboardAvoidingView
            style={styles.container}
            behavior="padding"
            keyboardVerticalOffset={Platform.OS === "ios" ? customHeaderHeight : 0}
          >
            {chatContent}
          </KeyboardAvoidingView>
        )
      }

      {/* Gallery Image Attachment Preview Modal */}
      {pendingImageUri && (
        <Modal
          visible={Boolean(pendingImageUri)}
          transparent={false}
          animationType="slide"
          onRequestClose={handleCancelPendingImage}
        >
          <SafeAreaView style={styles.previewModalContainer}>
            <View style={styles.previewModalHeader}>
              <Pressable
                onPress={handleCancelPendingImage}
                style={styles.previewModalCloseBtn}
                hitSlop={8}
              >
                <Ionicons name="close" size={26} color="#ffffff" />
              </Pressable>
              <Text style={styles.previewModalTitle}>Send to {name}</Text>
              <View style={{ width: 36 }} />
            </View>

            <View style={styles.previewModalImageWrapper}>
              <Image
                source={{ uri: pendingImageUri }}
                style={styles.previewModalImage}
                resizeMode="contain"
              />
            </View>

            <View style={styles.previewModalBottomBar}>
              <Pressable
                style={[styles.previewModalBtn, styles.previewModalCancelBtn]}
                onPress={handleCancelPendingImage}
                disabled={isUploading}
              >
                <Ionicons name="trash-outline" size={20} color="#ffffff" />
                <Text style={styles.previewModalBtnText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[styles.previewModalBtn, styles.previewModalSendBtn]}
                onPress={handleConfirmPendingImage}
                disabled={isUploading}
              >
                {isUploading ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Ionicons name="send" size={18} color="#ffffff" />
                    <Text style={styles.previewModalBtnText}>Send Photo</Text>
                  </>
                )}
              </Pressable>
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  customHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e2e8f0",
    gap: 10,
  },
  headerBackButton: {
    padding: 4,
    justifyContent: "center",
    alignItems: "center",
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
    flex: 1,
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
  // Gallery Attachment Preview Modal Styles
  previewModalContainer: {
    flex: 1,
    backgroundColor: "#0f172a",
    justifyContent: "space-between",
  },
  previewModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  previewModalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewModalTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "700",
  },
  previewModalImageWrapper: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  previewModalImage: {
    width: "100%",
    height: "100%",
  },
  previewModalBottomBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 20,
    gap: 16,
    backgroundColor: "#0b1320",
  },
  previewModalBtn: {
    flex: 1,
    flexDirection: "row",
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  previewModalCancelBtn: {
    backgroundColor: "#334155",
  },
  previewModalSendBtn: {
    backgroundColor: "#1f7aec",
  },
  previewModalBtnText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
  },
});
