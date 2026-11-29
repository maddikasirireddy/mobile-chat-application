// frontend/src/screens/SettingsScreen.js — Settings, Push Notifications & App Info
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  Pressable,
  TextInput,
  Alert,
  Platform,
  AppState,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import Constants from "expo-constants";
import {
  getStoredPushToken,
  getSettings,
  saveSettings,
  getSavedServerHost,
  saveServerHost,
} from "../storage/chatStorage";
import { SERVER_HOST, setServerHost, getHttpBaseUrl } from "../config";
import {
  registerForPushNotificationsAsync,
  getNotificationPermissionStatusAsync,
  ensureNotificationPermissionAsync,
  triggerHaptic,
  isRunningInExpoGo,
  scheduleLocalNotification,
} from "../services/notificationService";
import { reconnectWebSocket } from "../services/wsService";

export default function SettingsScreen() {
  const [pushToken, setPushToken] = useState(null);
  const [notificationPermission, setNotificationPermission] = useState("Checking...");
  const [canAskNotificationAgain, setCanAskNotificationAgain] = useState(true);
  const [serverAddress, setServerAddress] = useState(SERVER_HOST);
  const [serverStatus, setServerStatus] = useState("Testing...");
  const [tokenCopied, setTokenCopied] = useState(false);

  const [settings, setSettingsState] = useState({
    enablePush: true,
    soundEnabled: true,
    vibrateEnabled: true,
    autoReplyNotices: true,
  });

  useEffect(() => {
    loadSettingsData();
    checkServerConnection();

    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        loadSettingsData();
        checkServerConnection();
      }
    });
    return () => sub.remove();
  }, []);

  async function loadSettingsData() {
    // Stored push token
    const token = await getStoredPushToken();
    setPushToken(token);

    // Notification permissions (rechecked on mount and when returning from Android Settings)
    const perm = await getNotificationPermissionStatusAsync();
    setNotificationPermission(perm.status);
    setCanAskNotificationAgain(perm.canAskAgain);

    // Stored settings
    const storedSettings = await getSettings();
    setSettingsState(storedSettings);

    // Stored server host
    const savedHost = await getSavedServerHost();
    if (savedHost) {
      setServerAddress(savedHost);
      setServerHost(savedHost);
    }
  }

  async function checkServerConnection() {
    setServerStatus("Testing...");
    try {
      const res = await fetch(`${getHttpBaseUrl()}/`, { method: "GET" });
      if (res.ok) {
        setServerStatus("Online");
      } else {
        setServerStatus("Server Error");
      }
    } catch {
      setServerStatus("Offline");
    }
  }

  const handleSaveServerAddress = async () => {
    triggerHaptic.light();
    setServerHost(serverAddress);
    await saveServerHost(serverAddress);
    reconnectWebSocket();
    await checkServerConnection();
    Alert.alert("Server Configured", `Backend address set to: ${serverAddress}`);
  };

  const handleToggleSetting = (key) => {
    triggerHaptic.light();
    const updated = { ...settings, [key]: !settings[key] };
    setSettingsState(updated);
    saveSettings(updated);
  };

  const handleRequestPushToken = async () => {
    triggerHaptic.medium();
    const perm = await ensureNotificationPermissionAsync();
    setNotificationPermission(perm.status);
    setCanAskNotificationAgain(perm.canAskAgain);

    if (!perm.granted && !perm.canAskAgain) {
      Alert.alert(
        "Notifications Disabled in Settings",
        "Notification permission was permanently denied. Please open Android Settings and enable Notifications for this app.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }

    const result = await registerForPushNotificationsAsync();
    if (result.token) {
      setPushToken(result.token);
      setNotificationPermission("granted");
      Alert.alert("Push Notification Registered", "Expo Push Token generated and registered with backend.");
    } else if (result.status === "expo_go") {
      Alert.alert(
        "Expo Go Notice",
        `Local notifications permission: ${perm.status}. Remote FCM push tokens require an EAS Development Build or preview APK.`
      );
    } else {
      setNotificationPermission(result.status);
      Alert.alert(
        "Push Notification Registration",
        result.status === "simulator"
          ? "Remote push notifications require a physical device. Run on a physical phone to generate a token."
          : `Registration status: ${result.status}`
      );
    }
  };

  const handleTestNotification = async () => {
    triggerHaptic.medium();
    try {
      const res = await fetch(`${getHttpBaseUrl()}/test-push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Messenger Push Test",
          body: "Push notification system is working correctly!",
        }),
      });
      if (res.ok) {
        Alert.alert("Success", "Test notification dispatched from backend.");
      } else {
        Alert.alert("Notice", "Backend received request. Make sure a physical device is registered.");
      }
    } catch (err) {
      Alert.alert("Error", "Could not reach server: " + err.message);
    }
  };

  const handleTestLocalNotification = async () => {
    triggerHaptic.medium();
    const result = await scheduleLocalNotification({
      title: "Sakshi Mishra",
      body: "Hey! Tap this alert to jump straight into the conversation.",
      data: {
        chatId: "1",
        name: "Sakshi Mishra",
        avatar: "SM",
        isSimulated: 1,
      },
      bypassSuppression: true,
    });

    const perm = await getNotificationPermissionStatusAsync();
    setNotificationPermission(perm.status);
    setCanAskNotificationAgain(perm.canAskAgain);

    if (result?.ok) {
      Alert.alert(
        "Local Notification Sent",
        `Notification scheduled (ID: ${result.identifier}). Pull down the Android notification panel to view and tap it.`
      );
    } else if (result?.reason === "permission_denied") {
      if (!result.canAskAgain) {
        Alert.alert(
          "Permission Required in Settings",
          "Notifications are blocked for this app. Tap Open Settings to enable notifications, then return here.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ]
        );
      } else {
        Alert.alert(
          "Notification Permission Denied",
          "Please allow notification permissions when prompted so alerts can appear in your Android notification panel."
        );
      }
    } else {
      Alert.alert(
        "Notification Failed",
        result?.error || "Could not schedule local notification."
      );
    }
  };

  const handleOpenSettings = () => {
    triggerHaptic.light();
    Linking.openSettings();
  };

  const handleCopyToken = () => {
    triggerHaptic.success();
    setTokenCopied(true);
    setTimeout(() => setTokenCopied(false), 2500);
    Alert.alert("Token Copied", pushToken || "No token available.");
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>SD</Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>Student Developer</Text>
          <Text style={styles.profileRole}>React Native Messenger Demo</Text>
          <Text style={styles.profileSub}>Application & System Development</Text>
        </View>
      </View>

      {/* Backend Server Configuration Section */}
      <Text style={styles.sectionHeader}>BACKEND SERVER</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.rowLabelGroup}>
            <Ionicons name="server-outline" size={20} color="#1f7aec" />
            <Text style={styles.rowLabel}>Server Status</Text>
          </View>
          <View style={styles.statusPill}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    serverStatus === "Online"
                      ? "#10b981"
                      : serverStatus === "Testing..."
                        ? "#f59e0b"
                        : "#ef4444",
                },
              ]}
            />
            <Text style={styles.statusValue}>{serverStatus}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Server Host (IP:PORT)</Text>
          <View style={styles.hostInputRow}>
            <TextInput
              style={styles.hostInput}
              value={serverAddress}
              onChangeText={setServerAddress}
              placeholder="e.g. 192.168.1.10:3001"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Pressable style={styles.saveHostBtn} onPress={handleSaveServerAddress}>
              <Text style={styles.saveHostBtnText}>Save</Text>
            </Pressable>
          </View>
          <Text style={styles.inputHint}>
            Connect physical devices to the same Wi-Fi and enter your computer's LAN IP.
          </Text>
        </View>
      </View>

      {/* Push Notifications Section */}
      <Text style={styles.sectionHeader}>PUSH NOTIFICATIONS (FCM / EXPO)</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.rowLabelGroup}>
            <Ionicons name="notifications-outline" size={20} color="#1f7aec" />
            <Text style={styles.rowLabel}>Permission Status</Text>
          </View>
          <Text
            style={[
              styles.badgeTextValue,
              notificationPermission === "granted" && styles.grantedText,
              notificationPermission === "denied" && { color: "#dc2626", backgroundColor: "#fee2e2" },
            ]}
          >
            {notificationPermission === "denied" && !canAskNotificationAgain
              ? "denied (Settings)"
              : notificationPermission}
          </Text>
        </View>

        {notificationPermission === "denied" && (
          <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
            <Text style={{ fontSize: 12, color: "#b91c1c", lineHeight: 17 }}>
              {!canAskNotificationAgain
                ? "Notifications are blocked in Android Settings. Tap Open Settings below to enable them."
                : "Notification permission is denied. Tap Trigger Local Alert or Open Settings to grant permission."}
            </Text>
          </View>
        )}

        <View style={styles.divider} />

        <View style={styles.tokenSection}>
          <Text style={styles.tokenLabel}>Expo Push Token:</Text>
          <View style={styles.tokenBox}>
            <Text style={styles.tokenText} numberOfLines={2} selectable>
              {pushToken || (isRunningInExpoGo ? "Running in Expo Go (EAS dev build required for remote FCM push tokens)" : "No token registered yet (Requires physical device)")}
            </Text>
            {pushToken && (
              <Pressable style={styles.copyBtn} onPress={handleCopyToken}>
                <Ionicons
                  name={tokenCopied ? "checkmark" : "copy-outline"}
                  size={16}
                  color="#1f7aec"
                />
                <Text style={styles.copyBtnText}>{tokenCopied ? "Copied" : "Copy"}</Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={styles.actionRow}>
          <Pressable style={styles.actionButton} onPress={handleRequestPushToken}>
            <Ionicons name="refresh-circle-outline" size={18} color="#ffffff" />
            <Text style={styles.actionButtonText}>Register Device Token</Text>
          </Pressable>

          <Pressable style={[styles.actionButton, styles.testPushBtn]} onPress={handleTestNotification}>
            <Ionicons name="paper-plane-outline" size={18} color="#ffffff" />
            <Text style={styles.actionButtonText}>Send Test Push</Text>
          </Pressable>
        </View>

        <View style={[styles.actionRow, { marginTop: 8 }]}>
          <Pressable style={[styles.actionButton, styles.testLocalBtn]} onPress={handleTestLocalNotification}>
            <Ionicons name="notifications-circle-outline" size={18} color="#ffffff" />
            <Text style={styles.actionButtonText}>Trigger Local Alert</Text>
          </Pressable>

          <Pressable style={[styles.actionButton, styles.settingsBtn]} onPress={handleOpenSettings}>
            <Ionicons name="settings-outline" size={18} color="#ffffff" />
            <Text style={styles.actionButtonText}>Open Settings</Text>
          </Pressable>
        </View>
      </View>

      {/* Notification Preferences Section */}
      <Text style={styles.sectionHeader}>PREFERENCES</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.prefLabel}>Sound</Text>
          <Switch
            value={settings.soundEnabled}
            onValueChange={() => handleToggleSetting("soundEnabled")}
            trackColor={{ false: "#cbd5e1", true: "#93c5fd" }}
            thumbColor={settings.soundEnabled ? "#1f7aec" : "#f1f5f9"}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.row}>
          <Text style={styles.prefLabel}>Vibration (Haptics)</Text>
          <Switch
            value={settings.vibrateEnabled}
            onValueChange={() => handleToggleSetting("vibrateEnabled")}
            trackColor={{ false: "#cbd5e1", true: "#93c5fd" }}
            thumbColor={settings.vibrateEnabled ? "#1f7aec" : "#f1f5f9"}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.row}>
          <Text style={styles.prefLabel}>Simulated Auto-Replies</Text>
          <Switch
            value={settings.autoReplyNotices}
            onValueChange={() => handleToggleSetting("autoReplyNotices")}
            trackColor={{ false: "#cbd5e1", true: "#93c5fd" }}
            thumbColor={settings.autoReplyNotices ? "#1f7aec" : "#f1f5f9"}
          />
        </View>
      </View>

      {/* App & Device Info Section */}
      <Text style={styles.sectionHeader}>SYSTEM & ENVIRONMENT</Text>
      <View style={styles.card}>
        <View style={styles.infoRow}>
          <Text style={styles.infoKey}>App Version</Text>
          <Text style={styles.infoVal}>1.0.0 (Expo SDK 58)</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoKey}>Device Model</Text>
          <Text style={styles.infoVal}>{Device.modelName || "Unknown"}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoKey}>OS</Text>
          <Text style={styles.infoVal}>{Device.osName} {Device.osVersion}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoKey}>Physical Device</Text>
          <Text style={styles.infoVal}>{Device.isDevice ? "Yes" : "No (Simulator/Emulator)"}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoKey}>Android Channel</Text>
          <Text style={styles.infoVal}>default (High Importance)</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  profileAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#1f7aec",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  profileAvatarText: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "800",
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
  },
  profileRole: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1f7aec",
    marginTop: 2,
  },
  profileSub: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 2,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748b",
    marginBottom: 8,
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  rowLabelGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1e293b",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  badgeTextValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748b",
    textTransform: "capitalize",
  },
  grantedText: {
    color: "#16a34a",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#e2e8f0",
    marginVertical: 12,
  },
  inputGroup: {
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 6,
  },
  hostInputRow: {
    flexDirection: "row",
    gap: 8,
  },
  hostInput: {
    flex: 1,
    height: 42,
    backgroundColor: "#f1f5f9",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#0f172a",
  },
  saveHostBtn: {
    backgroundColor: "#1f7aec",
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  saveHostBtnText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
  inputHint: {
    fontSize: 11,
    color: "#94a3b8",
    marginTop: 6,
    lineHeight: 15,
  },
  tokenSection: {
    marginVertical: 4,
  },
  tokenLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 6,
  },
  tokenBox: {
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 10,
  },
  tokenText: {
    fontSize: 12,
    color: "#334155",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    marginTop: 6,
    gap: 4,
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1f7aec",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1f7aec",
    borderRadius: 10,
    height: 40,
    gap: 6,
  },
  testPushBtn: {
    backgroundColor: "#0284c7",
  },
  testLocalBtn: {
    backgroundColor: "#10b981",
  },
  settingsBtn: {
    backgroundColor: "#475569",
  },
  actionButtonText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  prefLabel: {
    fontSize: 15,
    fontWeight: "500",
    color: "#1e293b",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  infoKey: {
    fontSize: 13,
    color: "#64748b",
  },
  infoVal: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0f172a",
  },
});
