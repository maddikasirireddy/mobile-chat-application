// frontend/src/services/wsService.js — Shared WebSocket connection manager with auto-reconnect & global notifications
import { AppState } from "react-native";
import { getWsUrl } from "../config";
import { scheduleLocalNotification } from "./notificationService";

let socket = null;
let connected = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
let appStateSub = null;
let isManuallyClosed = false;

const messageListeners = new Set();
const statusListeners = new Set();

function notifyStatus(isOpen) {
  connected = isOpen;
  for (const listener of statusListeners) {
    try {
      listener(isOpen);
    } catch {}
  }
}

function notifyMessage(data) {
  for (const listener of messageListeners) {
    try {
      listener(data);
    } catch {}
  }
}

function scheduleReconnect() {
  if (isManuallyClosed || reconnectTimer) return;
  const delay = Math.min(1500 * Math.pow(1.5, reconnectAttempts), 6000);
  reconnectAttempts += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWebSocket();
  }, delay);
}

function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "C";
}

export function connectWebSocket() {
  if (
    socket &&
    (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  isManuallyClosed = false;

  if (!appStateSub) {
    appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && !connected) {
        reconnectAttempts = 0;
        connectWebSocket();
      }
    });
  }

  try {
    const ws = new WebSocket(getWsUrl());
    socket = ws;

    ws.onopen = () => {
      if (socket !== ws) return;
      reconnectAttempts = 0;
      notifyStatus(true);
    };

    ws.onmessage = (event) => {
      if (socket !== ws) return;
      try {
        const data = JSON.parse(event.data);

        // Global local-notification dispatch for incoming messages from contacts
        if (data.type === "message" && data.message && data.message.sender !== "me") {
          const incomingChatId = Number(data.chatId);
          const contactName = data.chatName || data.message.sender || `Chat #${incomingChatId}`;
          const contactAvatar = data.chatAvatar || initials(contactName);
          const isSimulated = data.isSimulated !== undefined ? Number(data.isSimulated) : 1;

          scheduleLocalNotification({
            title: contactName,
            body: data.message.type === "image" ? "📷 Sent a photo" : data.message.text || "New message",
            data: {
              chatId: String(incomingChatId),
              name: contactName,
              avatar: contactAvatar,
              isSimulated,
            },
            messageId: data.message.id,
          });
        }

        notifyMessage(data);
      } catch (err) {
        console.warn("[WS] Error parsing message:", err?.message || err);
      }
    };

    ws.onclose = () => {
      if (socket !== ws) return;
      notifyStatus(false);
      socket = null;
      scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose will handle reconnection
    };
  } catch (err) {
    console.warn("[WS] Failed to connect:", err?.message || err);
    notifyStatus(false);
    scheduleReconnect();
  }
}

export function reconnectWebSocket() {
  isManuallyClosed = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (socket) {
    try {
      socket.close();
    } catch {}
    socket = null;
  }
  notifyStatus(false);
  reconnectAttempts = 0;
  isManuallyClosed = false;
  connectWebSocket();
}

export function sendWsPayload(payload) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    try {
      socket.send(JSON.stringify(payload));
      return true;
    } catch (err) {
      console.warn("[WS] Send error:", err?.message || err);
      return false;
    }
  }
  return false;
}

export function isWsConnected() {
  return connected && socket?.readyState === WebSocket.OPEN;
}

export function subscribeWsMessages(listener) {
  messageListeners.add(listener);
  return () => {
    messageListeners.delete(listener);
  };
}

export function subscribeWsStatus(listener) {
  statusListeners.add(listener);
  try {
    listener(connected);
  } catch {}
  return () => {
    statusListeners.delete(listener);
  };
}
