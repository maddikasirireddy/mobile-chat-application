// frontend/src/services/notificationService.js — Expo Notifications & Haptics integration
import { Platform, AppState } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import * as Haptics from "expo-haptics";
import Constants from "expo-constants";
import { registerPushTokenWithBackend } from "../api/chatApi";
import { saveStoredPushToken } from "../storage/chatStorage";

// Detect if running inside standard Expo Go client
export const isRunningInExpoGo =
  Constants.appOwnership === "expo" ||
  Constants.executionEnvironment === "storeClient";

// 1. Configure foreground notification presentation handler (SDK 53+ / 58 compatible)
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
} catch (err) {
  console.warn("[Push] Error setting notification handler:", err?.message || err);
}

// 2. Setup Android Notification Channel with ID 'default'
export async function setupNotificationChannel() {
  if (Platform.OS === "android") {
    try {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Messenger Notifications",
        description: "Incoming messages and conversation alerts",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#1f7aec",
        sound: "default",
        enableVibrate: true,
        showBadge: true,
      });
    } catch (err) {
      console.warn("[Push] Error setting up notification channel:", err?.message || err);
    }
  }
}

// Active conversation tracker (to prevent redundant foreground notifications)
let currentActiveChatId = null;
const notifiedMessageIds = new Set();

export function setActiveChatId(chatId) {
  currentActiveChatId = chatId ? Number(chatId) : null;
}

export function getActiveChatId() {
  return currentActiveChatId;
}

// Check current notification permission status without prompting
export async function getNotificationPermissionStatusAsync() {
  try {
    const perm = await Notifications.getPermissionsAsync();
    return {
      status: perm.status,
      granted: perm.status === "granted",
      canAskAgain: perm.canAskAgain !== false,
    };
  } catch (err) {
    return {
      status: "error",
      granted: false,
      canAskAgain: true,
      error: err?.message || String(err),
    };
  }
}

// Ensure local notification permission is granted (works in Expo Go & EAS builds)
export async function ensureNotificationPermissionAsync() {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.status === "granted") {
      return { granted: true, status: "granted", canAskAgain: true };
    }

    if (current.canAskAgain === false) {
      return { granted: false, status: current.status, canAskAgain: false };
    }

    const requested = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });

    return {
      granted: requested.status === "granted",
      status: requested.status,
      canAskAgain: requested.canAskAgain !== false,
    };
  } catch (err) {
    return {
      granted: false,
      status: "error",
      canAskAgain: true,
      error: err?.message || String(err),
    };
  }
}

// 3. Local Notifications Dispatcher (Works independently of Firebase/remote push)
import * as Linking from 'expo-linking';

export async function scheduleLocalNotification({
  title,
  body,
  data = {},
  messageId = null,
  bypassSuppression = false,
}) {
  try {
    await setupNotificationChannel();

    // Suppress notification if user is actively viewing this conversation in foreground
    if (
      !bypassSuppression &&
      data.chatId &&
      Number(data.chatId) === currentActiveChatId &&
      AppState.currentState === "active"
    ) {
      return { ok: false, suppressed: true, reason: "active_chat" };
    }

    // Prevent duplicate notifications for the same message ID
    if (messageId !== null && messageId !== undefined) {
      const key = String(messageId);
      if (notifiedMessageIds.has(key)) {
        return { ok: false, suppressed: true, reason: "duplicate_message" };
      }
      notifiedMessageIds.add(key);
      if (notifiedMessageIds.size > 200) {
        const first = notifiedMessageIds.values().next().value;
        notifiedMessageIds.delete(first);
      }
    }

    // Verify/request Android notification permission before scheduling
    const perm = await ensureNotificationPermissionAsync();
    if (!perm.granted) {
      return {
        ok: false,
        reason: "permission_denied",
        status: perm.status,
        canAskAgain: perm.canAskAgain,
        error: perm.error,
      };
    }

    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: title || "New Message",
        body: body || "",
        sound: "default",
        data,
        ...(Platform.OS === "android" ? { channelId: "default" } : {}),
      },
      trigger: null, // deliver immediately
    });

    return { ok: true, identifier };
  } catch (err) {
    const errorMsg = err?.message || String(err);
    console.warn("[LocalNotification] Failed:", errorMsg);
    return { ok: false, reason: "error", error: errorMsg };
  }
}

// 4. Register for Remote Push Notifications (Safe for Expo Go and EAS Builds)
export async function registerForPushNotificationsAsync() {
  let token = null;

  try {
    await setupNotificationChannel();
  } catch (err) {
    console.warn("[Push] Channel setup warning:", err?.message || err);
  }

  // Ensure local notification permission is checked even in Expo Go
  await ensureNotificationPermissionAsync();

  // Guard against Expo Go: In Expo SDK 52+, Expo Go does not support remote push tokens.
  // Full remote push notification functionality is supported in EAS development/preview builds.
  if (isRunningInExpoGo) {
    console.log(
      "[Push] Running in Expo Go. Remote push tokens require an EAS Development Build; local notifications remain active."
    );
    return { token: null, status: "expo_go" };
  }

  if (!Device.isDevice) {
    console.log("[Push] Must run on a physical device for remote push notifications.");
    return { token: null, status: "simulator" };
  }

  try {
    const perm = await ensureNotificationPermissionAsync();
    if (!perm.granted) {
      console.warn("[Push] Notification permission was denied.");
      return { token: null, status: "denied", canAskAgain: perm.canAskAgain };
    }

    // Retrieve Expo project ID from configuration
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ||
      Constants?.easConfig?.projectId;

    const pushTokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    token = pushTokenData?.data;
    console.log("[Push] Generated Expo Push Token:", token);

    if (token) {
      // Save token locally and register with backend
      await saveStoredPushToken(token);
      await registerPushTokenWithBackend(token, Platform.OS);
    }

    return { token, status: "granted" };
  } catch (error) {
    console.warn("[Push] Error obtaining push token:", error.message);
    return { token: null, status: "error", error: error.message };
  }
}

// 5. Haptic Feedback Utilities
export const triggerHaptic = {
  light: () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
  },
  medium: () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
  },
  heavy: () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}
  },
  success: () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
  },
};
