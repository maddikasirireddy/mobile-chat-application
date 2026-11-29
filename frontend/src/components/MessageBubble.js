// frontend/src/components/MessageBubble.js — Text and Image Message Bubble
import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  Pressable,
  Modal,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { resolveImageUrl } from "../config";
import { Ionicons } from "@expo/vector-icons";

export default function MessageBubble({ message, onRetry }) {
  const insets = useSafeAreaInsets();
  const isMe = message.sender === "me";
  const isImage = message.type === "image" || Boolean(message.imageUrl) || Boolean(message.localImageUri);
  const imageUrl = resolveImageUrl(message.imageUrl || message.localImageUri);
  const [modalVisible, setModalVisible] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [modalImageLoading, setModalImageLoading] = useState(false);
  const [modalImageError, setModalImageError] = useState(false);

  const status = message.status || "sent"; // 'sending' | 'sent' | 'failed'

  return (
    <View style={[styles.wrapper, isMe ? styles.wrapperMine : styles.wrapperTheirs]}>
      <View
        style={[
          styles.bubble,
          isMe ? styles.mine : styles.theirs,
          isImage && styles.imageBubble,
          status === "failed" && styles.failedBubble,
        ]}
      >
        {/* Image Attachment (if applicable) */}
        {isImage && imageUrl && (
          <Pressable
            onPress={() => {
              setModalImageError(false);
              setModalImageLoading(true);
              setModalVisible(true);
            }}
            style={styles.imageContainer}
            accessibilityLabel="View full-screen image"
          >
            <Image
              source={{ uri: imageUrl }}
              style={styles.imageThumb}
              resizeMode="cover"
              onLoadStart={() => setImageLoading(true)}
              onLoadEnd={() => setImageLoading(false)}
            />
            {imageLoading && (
              <View style={styles.imageLoadingOverlay}>
                <ActivityIndicator color={isMe ? "#ffffff" : "#1f7aec"} />
              </View>
            )}
            {status === "sending" && (
              <View style={styles.imageStatusOverlay}>
                <ActivityIndicator color="#ffffff" size="small" />
                <Text style={styles.imageOverlayText}>Sending...</Text>
              </View>
            )}
          </Pressable>
        )}

        {/* Text Body */}
        {message.text ? (
          <Text style={[styles.text, isMe ? styles.mineText : styles.theirsText]}>
            {message.text}
          </Text>
        ) : null}

        {/* Timestamp & Outgoing Lifecycle Status */}
        <View style={styles.footerRow}>
          <Text style={[styles.time, isMe ? styles.mineTime : styles.theirsTime]}>
            {message.time || ""}
          </Text>
          {isMe && (
            <View style={styles.statusWrapper}>
              {status === "sending" && (
                <View style={styles.sendingRow}>
                  <ActivityIndicator size={10} color="rgba(255, 255, 255, 0.7)" />
                  <Text style={styles.statusSendingText}>Sending</Text>
                </View>
              )}
              {status === "sent" && (
                <Ionicons
                  name="checkmark-done"
                  size={14}
                  color="rgba(255, 255, 255, 0.85)"
                  style={styles.statusCheck}
                />
              )}
              {status === "failed" && (
                <Pressable
                  onPress={() => onRetry && onRetry(message)}
                  style={styles.retryBadge}
                  hitSlop={6}
                >
                  <Ionicons name="refresh-circle" size={16} color="#fee2e2" />
                  <Text style={styles.retryBadgeText}>Retry</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </View>

      {/* Full-screen Image Preview Modal */}
      {isImage && imageUrl && (
        <Modal
          visible={modalVisible}
          transparent={false}
          statusBarTranslucent={true}
          animationType="fade"
          onRequestClose={() => setModalVisible(false)}
        >
          <View
            style={[
              styles.modalBackdrop,
              {
                paddingTop: Math.max(insets.top, 16),
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            <View style={styles.modalTopBar}>
              <Pressable
                style={styles.modalCloseButton}
                onPress={() => setModalVisible(false)}
                hitSlop={12}
                accessibilityLabel="Close full-screen image"
              >
                <Ionicons name="close" size={26} color="#ffffff" />
              </Pressable>
            </View>

            <View style={styles.modalImageContainer}>
              <Image
                source={{ uri: imageUrl }}
                style={styles.modalFullImage}
                resizeMode="contain"
                onLoadStart={() => setModalImageLoading(true)}
                onLoadEnd={() => setModalImageLoading(false)}
                onError={() => {
                  setModalImageLoading(false);
                  setModalImageError(true);
                }}
              />
              {modalImageLoading && (
                <View style={styles.modalStatusOverlay}>
                  <ActivityIndicator size="large" color="#ffffff" />
                </View>
              )}
              {modalImageError && (
                <View style={styles.modalStatusOverlay}>
                  <Ionicons name="alert-circle-outline" size={44} color="#f87171" />
                  <Text style={styles.modalErrorText}>Could not load full-size image.</Text>
                </View>
              )}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginVertical: 4,
    paddingHorizontal: 12,
  },
  wrapperMine: {
    alignItems: "flex-end",
  },
  wrapperTheirs: {
    alignItems: "flex-start",
  },
  bubble: {
    maxWidth: "80%",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  imageBubble: {
    paddingHorizontal: 5,
    paddingTop: 5,
    paddingBottom: 7,
  },
  mine: {
    backgroundColor: "#1f7aec",
    borderBottomRightRadius: 4,
  },
  failedBubble: {
    backgroundColor: "#ef4444",
  },
  theirs: {
    backgroundColor: "#ffffff",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  text: {
    fontSize: 15,
    lineHeight: 20,
    flexWrap: "wrap",
  },
  mineText: {
    color: "#ffffff",
  },
  theirsText: {
    color: "#0f172a",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 4,
    gap: 4,
  },
  time: {
    fontSize: 10,
  },
  mineTime: {
    color: "rgba(255, 255, 255, 0.75)",
  },
  theirsTime: {
    color: "#94a3b8",
  },
  statusWrapper: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 2,
  },
  sendingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  statusSendingText: {
    fontSize: 9,
    color: "rgba(255, 255, 255, 0.75)",
  },
  statusCheck: {
    marginLeft: 2,
  },
  retryBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.2)",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    gap: 2,
  },
  retryBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#ffffff",
  },
  imageStatusOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  imageOverlayText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "600",
  },
  imageContainer: {
    width: 220,
    height: 180,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
    marginBottom: 4,
  },
  imageThumb: {
    width: "100%",
    height: "100%",
  },
  imageLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "#000000",
    justifyContent: "space-between",
  },
  modalTopBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: 16,
    paddingVertical: 8,
    zIndex: 10,
  },
  modalCloseButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalImageContainer: {
    flex: 1,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  modalFullImage: {
    width: "100%",
    height: "100%",
  },
  modalStatusOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    gap: 10,
  },
  modalErrorText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
});
