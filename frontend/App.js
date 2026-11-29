// frontend/App.js — Root application with Bottom Tabs, Native Stack & Notification Deep Linking
import React, { useEffect, useRef } from "react";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  NavigationContainer,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";

// Screens
import ChatListScreen from "./src/screens/ChatListScreen";
import IndividualChatScreen from "./src/screens/IndividualChatScreen";
import CameraScreen from "./src/screens/CameraScreen";
import SettingsScreen from "./src/screens/SettingsScreen";

// Services
import {
  setupNotificationChannel,
  registerForPushNotificationsAsync,
} from "./src/services/notificationService";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
export const navigationRef = createNavigationContainerRef();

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
  const notificationListener = useRef(null);
  const responseListener = useRef(null);

  useEffect(() => {
    // 1. Setup notification channels and register push token safely
    async function initNotifications() {
      try {
        await setupNotificationChannel();
        await registerForPushNotificationsAsync();
      } catch (err) {
        console.warn("[Notifications] Initialization notice:", err?.message || err);
      }
    }
    initNotifications();

    // 2. Notification listener while app is running in foreground
    try {
      notificationListener.current =
        Notifications.addNotificationReceivedListener((notification) => {
          console.log("[Notification Received]:", notification?.request?.content?.title);
        });
    } catch (err) {
      console.warn("[Notifications] Error adding received listener:", err?.message || err);
    }

    // 3. Response listener when user taps a notification
    try {
      responseListener.current =
        Notifications.addNotificationResponseReceivedListener((response) => {
          const data = response?.notification?.request?.content?.data;
          if (data && data.chatId && navigationRef.isReady()) {
            navigationRef.navigate("IndividualChat", {
              chatId: Number(data.chatId),
              name: data.name || "Chat",
            });
          }
        });
    } catch (err) {
      console.warn("[Notifications] Error adding response listener:", err?.message || err);
    }

    // 4. Handle notification that launched app from closed state (cold start)
    try {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) {
            const data = response?.notification?.request?.content?.data;
            if (data && data.chatId && navigationRef.isReady()) {
              navigationRef.navigate("IndividualChat", {
                chatId: Number(data.chatId),
                name: data.name || "Chat",
              });
            }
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
    try {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) {
            const data = response?.notification?.request?.content?.data;
            if (data && data.chatId && navigationRef.isReady()) {
              navigationRef.navigate("IndividualChat", {
                chatId: Number(data.chatId),
                name: data.name || "Chat",
              });
            }
          }
        })
        .catch(() => {});
    } catch {}
  };

  return (
    <SafeAreaProvider>
      <NavigationContainer ref={navigationRef} onReady={handleNavReady}>
        <Stack.Navigator>
          {/* Main Tabs (Chats, Settings) */}
          <Stack.Screen
            name="MainTabs"
            component={MainTabNavigator}
            options={{ headerShown: false }}
          />

          {/* Individual Conversation Screen */}
          <Stack.Screen
            name="IndividualChat"
            component={IndividualChatScreen}
            options={{
              headerBackTitle: "Back",
              headerTintColor: "#1f7aec",
              headerStyle: {
                backgroundColor: "#ffffff",
              },
              headerShadowVisible: true,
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
