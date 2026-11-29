// frontend/App.js — Root application with Bottom Tabs, Native Stack & Notification Deep Linking
import React, { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  NavigationContainer,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import * as Linking from 'expo-linking';

// Screens
import ChatListScreen from "./src/screens/ChatListScreen";
import IndividualChatScreen from "./src/screens/IndividualChatScreen";
import CameraScreen from "./src/screens/CameraScreen";
import SettingsScreen from "./src/screens/SettingsScreen";

// Services & Config
import {
  setupNotificationChannel,
  ensureNotificationPermissionAsync,
  registerForPushNotificationsAsync,
} from "./src/services/notificationService";
import { connectWebSocket } from "./src/services/wsService";
import { getSavedServerHost } from "./src/storage/chatStorage";
import { setServerHost } from "./src/config";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
import { navigationRef } from "./src/navigation/RootNavigation";

// Bottom Tab Navigator for Chats & Settings
function MainTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === "Chats") {
            iconName = focused ? "chatbubbles" : "chatbubbles-outline";
          } else if (route.name === "Settings") {
            iconName = focused ? "settings" : "settings-outline";
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: "#1f7aec",
        tabBarInactiveTintColor: "#94a3b8",
        tabBarStyle: {
          backgroundColor: "#ffffff",
          borderTopColor: "#e2e8f0",
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "600",
        },
        headerStyle: {
          backgroundColor: "#ffffff",
        },
        headerTitleStyle: {
          fontWeight: "700",
          color: "#0f172a",
        },
        headerShadowVisible: false,
      })}
    >
      <Tab.Screen
        name="Chats"
        component={ChatListScreen}
        options={{ headerShown: false }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: "Settings" }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const linking = {
    prefixes: [Linking.createURL('/')],
    config: {
      screens: {
        IndividualChat: {
          path: 'chat/:chatId',
          parse: { chatId: (id) => Number(id) },
        },
      },
    },
  };
  const notificationListener = useRef(null);
  const responseListener = useRef(null);
  const handledResponseIds = useRef(new Set());
  const pendingNavDataRef = useRef(null);

  const navigateFromNotification = (response) => {
    // DEBUG LOGGING (preserve diagnostic info)
    console.log('[Notification Debug] Response received', {
      timestamp: new Date().toISOString(),
      identifier: response?.notification?.request?.identifier,
      payload: response?.notification?.request?.content?.data,
      appState: AppState.currentState,
      navigationReady: navigationRef.isReady(),
      currentRoute: navigationRef.getCurrentRoute?.(),
    });

    if (!response) return;
    const responseId = response?.notification?.request?.identifier;
    // Prevent duplicate processing – but only after successful navigation
    if (responseId && handledResponseIds.current.has(responseId)) {
      console.log('[Notification] Duplicate response ignored (already handled):', responseId);
      return;
    }

    const data = response?.notification?.request?.content?.data;
    if (!data || data.chatId == null) {
      console.warn('[Notification] Invalid payload – missing chatId. Staying on chat list.');
      // Safe fallback: stay on current screen (or navigate to MainTabs if desired)
      return;
    }

    // Build navigation params, accepting both string and numeric IDs
    const chatIdNum = Number(data.chatId);
    const params = {
      chatId: isNaN(chatIdNum) ? data.chatId : chatIdNum,
      name: data.name || 'Chat',
      avatar: data.avatar,
      isSimulated: data.isSimulated !== undefined ? Number(data.isSimulated) : 1,
    };

    const dispatchNavigation = () => {
      try {
        console.log('[Notification] Navigating to IndividualChat with params', params);
        // Direct internal navigation – no external URL opening
        navigationRef.navigate('IndividualChat', params);
        // Mark as handled only after navigation succeeds
        if (responseId) handledResponseIds.current.add(responseId);
      } catch (err) {
        console.error('[Notification] Navigation error:', err);
        // If navigation fails, fallback to chat list
        navigationRef.navigate('MainTabs');
      }
    };

    if (navigationRef.isReady()) {
      dispatchNavigation();
    } else {
      // Queue the navigation until the container is ready
      pendingNavDataRef.current = { params, responseId };
    }
  };


  useEffect(() => {
    // 1. Restore saved server host and start shared WebSocket connection
    async function initNetworking() {
      try {
        const savedHost = await getSavedServerHost();
        if (savedHost) {
          setServerHost(savedHost);
        }
      } catch {}
      connectWebSocket();
    }
    initNetworking();

    // 2. Setup notification channels, request local permission, and register remote push token safely
    async function initNotifications() {
      try {
        await setupNotificationChannel();
        await ensureNotificationPermissionAsync();
        await registerForPushNotificationsAsync();
      } catch (err) {
        console.warn("[Notifications] Initialization notice:", err?.message || err);
      }
    }
    initNotifications();

    // 3. Notification listener while app is running in foreground
    try {
      notificationListener.current =
        Notifications.addNotificationReceivedListener((notification) => {
          console.log("[Notification Received]:", notification?.request?.content?.title);
        });
    } catch (err) {
      console.warn("[Notifications] Error adding received listener:", err?.message || err);
    }

    // 4. Response listener when user taps a notification (foreground / background)
    try {
      responseListener.current =
        Notifications.addNotificationResponseReceivedListener((response) => {
          navigateFromNotification(response);
        });
    } catch (err) {
      console.warn("[Notifications] Error adding response listener:", err?.message || err);
    }

    // 5. Handle notification that launched app from closed state (cold start)
    try {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) {
            navigateFromNotification(response);
          }
        })
        .catch((err) => {
          console.warn("[Notifications] Cold start check notice:", err?.message || err);
        });
    } catch (err) {
      console.warn("[Notifications] Cold start call notice:", err?.message || err);
    }

    return () => {
      if (notificationListener.current) {
        try {
          notificationListener.current.remove();
        } catch {}
      }
      if (responseListener.current) {
        try {
          responseListener.current.remove();
        } catch {}
      }
    };
  }, []);

  const handleNavReady = () => {
    if (pendingNavDataRef.current && navigationRef.isReady()) {
      const params = pendingNavDataRef.current;
      pendingNavDataRef.current = null;
      navigationRef.navigate("IndividualChat", params);
      return;
    }
    try {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) {
            navigateFromNotification(response);
          }
        })
        .catch(() => {});
    } catch {}
  };

  return (
    <SafeAreaProvider>
            <NavigationContainer linking={linking} ref={navigationRef} onReady={handleNavReady}>
        <Stack.Navigator>
          {/* Main Tabs (Chats, Settings) */}
          <Stack.Screen
            name="MainTabs"
            component={MainTabNavigator}
            options={{ headerShown: false }}
          />

          {/* Individual Conversation Screen (Custom safe-area header inside screen) */}
          <Stack.Screen
            name="IndividualChat"
            component={IndividualChatScreen}
            options={{
              headerShown: false,
            }}
          />

          {/* Camera Screen (Opened from within conversation) */}
          <Stack.Screen
            name="CameraScreen"
            component={CameraScreen}
            options={{
              headerShown: false,
              animation: "slide_from_bottom",
            }}
          />
        </Stack.Navigator>
      </NavigationContainer>
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
