// frontend/src/screens/CameraScreen.js — In-app camera capture using Expo CameraView
import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  ActivityIndicator,
  Linking,
  AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Ionicons } from "@expo/vector-icons";
import { triggerHaptic } from "../services/notificationService";

export default function CameraScreen({ navigation, route }) {
  const { chatId, name, avatar, isSimulated } = route.params || {};
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState("back");
  const [flash, setFlash] = useState("off");
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const cameraRef = useRef(null);

  // Recheck camera permissions if returning from Android Settings
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        requestPermission();
      }
    });
    return () => sub.remove();
  }, [requestPermission]);

  // Return to chat with confirmed photo URI preserving conversation parameters
  const handleConfirmPhoto = () => {
    triggerHaptic.success();
    if (capturedPhoto?.uri) {
      navigation.navigate({
        name: "IndividualChat",
        params: {
          capturedPhotoUri: capturedPhoto.uri,
          chatId,
          name,
          avatar,
          isSimulated,
        },
        merge: true,
      });
    }
  };

  const handleRetake = () => {
    triggerHaptic.light();
    setPreviewError(false);
    setPreviewLoading(false);
    setCapturedPhoto(null);
  };

  const handleToggleFacing = () => {
    triggerHaptic.light();
    setFacing((current) => (current === "back" ? "front" : "back"));
  };

  const handleToggleFlash = () => {
    triggerHaptic.light();
    setFlash((current) => (current === "off" ? "on" : "off"));
  };

  const handleTakePicture = async () => {
    if (cameraRef.current && !isCapturing) {
      try {
        setIsCapturing(true);
        triggerHaptic.medium();
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.8,
          skipProcessing: false,
        });
        if (photo?.uri) {
          const normalizedUri =
            photo.uri.startsWith("file://") ||
            photo.uri.startsWith("content://") ||
            photo.uri.startsWith("http")
              ? photo.uri
              : `file://${photo.uri}`;
          setPreviewError(false);
          setCapturedPhoto({ ...photo, uri: normalizedUri });
        }
      } catch (err) {
        console.warn("Failed to take photo:", err);
      } finally {
        setIsCapturing(false);
      }
    }
  };

  // Permission not determined yet
  if (!permission) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1f7aec" />
      </View>
    );
  }

  // Permission denied state
  if (!permission.granted) {
    const isPermanentlyDenied = permission.canAskAgain === false;

    return (
      <SafeAreaView style={styles.centered}>
        <Ionicons
          name={isPermanentlyDenied ? "settings-outline" : "camera-outline"}
          size={64}
          color="#64748b"
        />
        <Text style={styles.permTitle}>
          {isPermanentlyDenied ? "Permission Required in Settings" : "Camera Permission Required"}
        </Text>
        <Text style={styles.permText}>
          {isPermanentlyDenied
            ? "Camera access was permanently disabled in Android Settings. Please tap below to open Settings and allow camera permissions."
            : "Messenger needs access to your camera to take and send photos directly in your conversations."}
        </Text>
        {isPermanentlyDenied ? (
          <Pressable
            style={styles.permButton}
            onPress={() => {
              triggerHaptic.medium();
              Linking.openSettings();
            }}
          >
            <Text style={styles.permButtonText}>Open Android Settings</Text>
          </Pressable>
        ) : (
          <Pressable
            style={styles.permButton}
            onPress={() => {
              triggerHaptic.medium();
              requestPermission();
            }}
          >
            <Text style={styles.permButtonText}>Grant Camera Permission</Text>
          </Pressable>
        )}
        <Pressable
          style={styles.cancelButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {/* Captured Photo Preview Screen */}
      {capturedPhoto ? (
        <View style={styles.previewContainer}>
          <View style={styles.previewImageWrapper}>
            <Image
              key={capturedPhoto.uri}
              source={{ uri: capturedPhoto.uri }}
              style={styles.previewImage}
              resizeMode="contain"
              onLoadStart={() => setPreviewLoading(true)}
              onLoadEnd={() => setPreviewLoading(false)}
              onError={(e) => {
                console.warn("Preview image error:", e?.nativeEvent?.error);
                setPreviewLoading(false);
                setPreviewError(true);
              }}
            />
            {previewLoading && (
              <View style={styles.previewLoaderOverlay}>
                <ActivityIndicator size="large" color="#ffffff" />
              </View>
            )}
            {previewError && (
              <View style={styles.previewLoaderOverlay}>
                <Ionicons name="image-outline" size={48} color="#94a3b8" />
                <Text style={styles.previewErrorText}>
                  Unable to render preview, you can still send or retake.
                </Text>
              </View>
            )}
          </View>

          <SafeAreaView style={styles.previewOverlay} pointerEvents="box-none">
            <View style={styles.previewTopBar}>
              <Pressable
                style={styles.iconCircle}
                onPress={() => navigation.goBack()}
                accessibilityLabel="Cancel camera"
              >
                <Ionicons name="close" size={24} color="#ffffff" />
              </Pressable>
              <Text style={styles.previewTitle}>Photo Preview</Text>
              <View style={styles.bottomSidePlaceholder} />
            </View>

            <View style={styles.previewActions}>
              <Pressable
                style={[styles.actionBtn, styles.retakeBtn]}
                onPress={handleRetake}
              >
                <Ionicons name="refresh" size={20} color="#ffffff" />
                <Text style={styles.btnText}>Retake</Text>
              </Pressable>

              <Pressable
                style={[styles.actionBtn, styles.confirmBtn]}
                onPress={handleConfirmPhoto}
              >
                <Ionicons name="send" size={20} color="#ffffff" />
                <Text style={styles.btnText}>Send Photo</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>
      ) : (
        /* Live Viewfinder */
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing={facing}
          flash={flash}
        >
          <SafeAreaView style={styles.cameraOverlay}>
            {/* Top Bar: Close, Flash */}
            <View style={styles.cameraTopBar}>
              <Pressable
                style={styles.iconCircle}
                onPress={() => navigation.goBack()}
              >
                <Ionicons name="close" size={24} color="#ffffff" />
              </Pressable>

              <Pressable
                style={styles.iconCircle}
                onPress={handleToggleFlash}
              >
                <Ionicons
                  name={flash === "on" ? "flash" : "flash-off"}
                  size={22}
                  color={flash === "on" ? "#facc15" : "#ffffff"}
                />
              </Pressable>
            </View>

            {/* Bottom Bar: Flip Camera & Shutter Button */}
            <View style={styles.cameraBottomBar}>
              <View style={styles.bottomSidePlaceholder} />

              {/* Shutter Button */}
              <Pressable
                style={styles.shutterOuter}
                onPress={handleTakePicture}
                disabled={isCapturing}
              >
                <View style={styles.shutterInner}>
                  {isCapturing && (
                    <ActivityIndicator size="small" color="#1f7aec" />
                  )}
                </View>
              </Pressable>

              {/* Flip Camera */}
              <Pressable
                style={[styles.iconCircle, styles.flipBtn]}
                onPress={handleToggleFacing}
              >
                <Ionicons name="camera-reverse" size={24} color="#ffffff" />
              </Pressable>
            </View>
          </SafeAreaView>
        </CameraView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  centered: {
    flex: 1,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
  },
  permTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0f172a",
    marginTop: 18,
    marginBottom: 8,
  },
  permText: {
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  permButton: {
    backgroundColor: "#1f7aec",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    width: "100%",
    alignItems: "center",
  },
  permButtonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 15,
  },
  cancelButton: {
    marginTop: 14,
    paddingVertical: 10,
  },
  cancelButtonText: {
    color: "#64748b",
    fontSize: 14,
    fontWeight: "600",
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    justifyContent: "space-between",
    backgroundColor: "transparent",
  },
  cameraTopBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
  },
  cameraBottomBar: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingBottom: 28,
  },
  bottomSidePlaceholder: {
    width: 44,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
  },
  flipBtn: {},
  previewContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },
  previewImageWrapper: {
    flex: 1,
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000000",
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  previewLoaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    padding: 24,
  },
  previewErrorText: {
    color: "#e2e8f0",
    fontSize: 14,
    textAlign: "center",
    marginTop: 12,
  },
  previewOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "space-between",
    backgroundColor: "transparent",
  },
  previewTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  previewTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "700",
    textShadowColor: "rgba(0, 0, 0, 0.7)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  previewActions: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    paddingBottom: 32,
    paddingHorizontal: 20,
    gap: 16,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  retakeBtn: {
    backgroundColor: "rgba(15, 23, 42, 0.8)",
  },
  confirmBtn: {
    backgroundColor: "#1f7aec",
  },
  btnText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 16,
  },
});
