// frontend/src/config.js — Central server configuration
import { Platform } from "react-native";

// Default host address:
// On Android emulator: 10.0.2.2 points to host machine
// On iOS simulator: localhost points to host machine
// On physical devices: replace with your laptop's local LAN IP (e.g., 192.168.1.X or 11.6.2.24)
export const DEFAULT_HOST = Platform.OS === "android" ? "10.0.2.2:3001" : "localhost:3001";

// LAN IP detected from backend startup
export const LAN_HOST = "11.6.2.24:3001";

// Active host used by the application (defaults to LAN_HOST for easy physical & emulator testing)
export let SERVER_HOST = LAN_HOST;

export function setServerHost(newHost) {
  if (newHost && typeof newHost === "string") {
    SERVER_HOST = newHost.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  }
}

export function getHttpBaseUrl() {
  return `http://${SERVER_HOST}`;
}

export function getWsUrl() {
  return `ws://${SERVER_HOST}/ws`;
}

// Helper to convert relative image URLs (/uploads/...) to fully qualified URLs
export function resolveImageUrl(url) {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("file://") || url.startsWith("content://")) {
    return url;
  }
  const cleanPath = url.startsWith("/") ? url : `/${url}`;
  return `${getHttpBaseUrl()}${cleanPath}`;
}
