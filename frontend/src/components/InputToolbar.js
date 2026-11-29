// frontend/src/components/InputToolbar.js — Message input bar with camera & gallery buttons
import React from "react";
import { View, TextInput, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "../services/notificationService";

export default function InputToolbar({
  text,
  onChangeText,
  onSend,
  onPressCamera,
  onPressGallery,
  isSending = false,
  bottomInset = 0,
}) {
  const canSend = Boolean(text && text.trim().length > 0) && !isSending;

  const handleSend = () => {
    if (canSend) {
      triggerHaptic.medium();
      onSend();
    }
  };

  const handleCamera = () => {
    triggerHaptic.light();
    onPressCamera();
  };

  const handleGallery = () => {
    triggerHaptic.light();
    onPressGallery();
  };

  return (
    <View style={[styles.container, { paddingBottom: 8 + Math.max(bottomInset, 0) }]}>
      {/* Media Attachment Actions */}
      <View style={styles.actionButtons}>
        <Pressable
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
          onPress={handleCamera}
          hitSlop={8}
          accessibilityLabel="Open camera"
        >
          <Ionicons name="camera" size={24} color="#1f7aec" />
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
          onPress={handleGallery}
          hitSlop={8}
          accessibilityLabel="Pick image from gallery"
        >
          <Ionicons name="image" size={24} color="#1f7aec" />
        </Pressable>
      </View>

      {/* Text Input Field */}
      <View style={styles.inputWrapper}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={onChangeText}
          placeholder="Message..."
          placeholderTextColor="#94a3b8"
          multiline={true}
          maxLength={1000}
        />
      </View>

      {/* Send Button */}
      <Pressable
        style={({ pressed }) => [
          styles.sendButton,
          canSend ? styles.sendButtonActive : styles.sendButtonDisabled,
          pressed && canSend && styles.sendButtonPressed,
        ]}
        onPress={handleSend}
        disabled={!canSend}
        hitSlop={6}
        accessibilityLabel="Send message"
      >
        {isSending ? (
          <ActivityIndicator size="small" color="#ffffff" />
        ) : (
          <Ionicons
            name="send"
            size={18}
            color={canSend ? "#ffffff" : "#94a3b8"}
            style={{ marginLeft: 2 }}
          />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#ffffff",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#e2e8f0",
  },
  actionButtons: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 6,
    gap: 4,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
  },
  pressed: {
    backgroundColor: "#f1f5f9",
  },
  inputWrapper: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    backgroundColor: "#f1f5f9",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginHorizontal: 8,
    justifyContent: "center",
  },
  input: {
    fontSize: 15,
    color: "#0f172a",
    paddingTop: 0,
    paddingBottom: 0,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 1,
  },
  sendButtonActive: {
    backgroundColor: "#1f7aec",
  },
  sendButtonDisabled: {
    backgroundColor: "#e2e8f0",
  },
  sendButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
});
