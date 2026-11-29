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
import { SafeAreaView } from "react-native-safe-area-context";
import { resolveImageUrl } from "../config";
import { Ionicons } from "@expo/vector-icons";

export default function MessageBubble({ message }) {
  const isMe = message.sender === "me";
  const isImage = message.type === "image" || Boolean(message.imageUrl);
  const imageUrl = resolveImageUrl(message.imageUrl);
  const [modalVisible, setModalVisible] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);

  return (
    <View style={[styles.wrapper, isMe ? styles.wrapperMine : styles.wrapperTheirs]}>
      <View
        style={[
          styles.bubble,
          isMe ? styles.mine : styles.theirs,
          isImage && styles.imageBubble,
        ]}
      >
        {/* Image Attachment (if applicable) */}
        {isImage && imageUrl && (
          <Pressable onPress={() => setModalVisible(true)} style={styles.imageContainer}>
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
          </Pressable>
        )}

        {/* Text Body */}
        {message.text ? (
          <Text style={[styles.text, isMe ? styles.mineText : styles.theirsText]}>
            {message.text}
          </Text>
        ) : null}

        {/* Timestamp & Status */}
        <View style={styles.footerRow}>
          <Text style={[styles.time, isMe ? styles.mineTime : styles.theirsTime]}>
            {message.time || ""}
          </Text>
          {isMe && (
            <Ionicons
              name="checkmark-done"
              size={14}
              color="rgba(255, 255, 255, 0.8)"
              style={styles.statusCheck}
            />
          )}
        </View>
      </View>

      {/* Full-screen Image Preview Modal */}
      {isImage && imageUrl && (
        <Modal
          visible={modalVisible}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setModalVisible(false)}
        >
          <SafeAreaView style={styles.modalBackdrop}>
            <Pressable
              style={styles.modalCloseButton}
              onPress={() => setModalVisible(false)}
            >
              <Ionicons name="close-circle" size={36} color="#ffffff" />
            </Pressable>
            <View style={styles.modalImageContainer}>
              <Image
                source={{ uri: imageUrl }}
                style={styles.modalFullImage}
                resizeMode="contain"
              />
            </View>
          </SafeAreaView>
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
  theirs: {
    backgroundColor: "#ffffff",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  text: {
    fontSize: 15,
    lineHeight: 20,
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
  statusCheck: {
    marginLeft: 2,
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
    backgroundColor: "rgba(0, 0, 0, 0.95)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalCloseButton: {
    position: "absolute",
    top: 50,
    right: 20,
    zIndex: 10,
  },
  modalImageContainer: {
    width: "100%",
    height: "80%",
    justifyContent: "center",
    alignItems: "center",
  },
  modalFullImage: {
    width: "100%",
    height: "100%",
  },
});
