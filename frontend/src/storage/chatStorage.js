// frontend/src/storage/chatStorage.js — AsyncStorage helpers for offline caching & drafts
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  CHATS: "@messenger/cached_chats",
  MESSAGES_PREFIX: "@messenger/messages_",
  DRAFT_PREFIX: "@messenger/draft_",
  PUSH_TOKEN: "@messenger/push_token",
  SETTINGS: "@messenger/settings",
  SERVER_HOST: "@messenger/server_host",
};

// ---------- Chats Cache ----------
export async function saveCachedChats(chats) {
  try {
    if (chats && Array.isArray(chats)) {
      await AsyncStorage.setItem(KEYS.CHATS, JSON.stringify(chats));
    }
  } catch (err) {
    console.warn("Error saving cached chats:", err);
  }
}

export async function getCachedChats() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.CHATS);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn("Error reading cached chats:", err);
    return [];
  }
}

// ---------- Messages Cache ----------
export async function saveCachedMessages(chatId, messages) {
  try {
    if (chatId && Array.isArray(messages)) {
      await AsyncStorage.setItem(`${KEYS.MESSAGES_PREFIX}${chatId}`, JSON.stringify(messages));
    }
  } catch (err) {
    console.warn(`Error saving cached messages for chat ${chatId}:`, err);
  }
}

export async function getCachedMessages(chatId) {
  try {
    const raw = await AsyncStorage.getItem(`${KEYS.MESSAGES_PREFIX}${chatId}`);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn(`Error reading cached messages for chat ${chatId}:`, err);
    return [];
  }
}

// ---------- Drafts Cache (as taught in React_native-04) ----------
export async function saveDraft(chatId, text) {
  try {
    const key = `${KEYS.DRAFT_PREFIX}${chatId}`;
    if (!text || !text.trim()) {
      await AsyncStorage.removeItem(key);
    } else {
      await AsyncStorage.setItem(key, text);
    }
  } catch (err) {
    console.warn(`Error saving draft for chat ${chatId}:`, err);
  }
}

export async function getDraft(chatId) {
  try {
    const text = await AsyncStorage.getItem(`${KEYS.DRAFT_PREFIX}${chatId}`);
    return text || "";
  } catch (err) {
    console.warn(`Error reading draft for chat ${chatId}:`, err);
    return "";
  }
}

export async function clearDraft(chatId) {
  try {
    await AsyncStorage.removeItem(`${KEYS.DRAFT_PREFIX}${chatId}`);
  } catch (err) {
    console.warn(`Error clearing draft for chat ${chatId}:`, err);
  }
}

// ---------- Push Token & Settings ----------
export async function saveStoredPushToken(token) {
  try {
    if (token) {
      await AsyncStorage.setItem(KEYS.PUSH_TOKEN, token);
    }
  } catch (err) {
    console.warn("Error storing push token:", err);
  }
}

export async function getStoredPushToken() {
  try {
    return await AsyncStorage.getItem(KEYS.PUSH_TOKEN);
  } catch (err) {
    return null;
  }
}

export async function getSettings() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SETTINGS);
    return raw
      ? JSON.parse(raw)
      : {
          enablePush: true,
          soundEnabled: true,
          vibrateEnabled: true,
          autoReplyNotices: true,
        };
  } catch {
    return { enablePush: true, soundEnabled: true, vibrateEnabled: true, autoReplyNotices: true };
  }
}

export async function saveSettings(settings) {
  try {
    await AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch (err) {
    console.warn("Error saving settings:", err);
  }
}

export async function getSavedServerHost() {
  try {
    return await AsyncStorage.getItem(KEYS.SERVER_HOST);
  } catch {
    return null;
  }
}

export async function saveServerHost(host) {
  try {
    if (host) {
      await AsyncStorage.setItem(KEYS.SERVER_HOST, host);
    }
  } catch (err) {
    console.warn("Error saving server host:", err);
  }
}
