// frontend/src/api/chatApi.js — REST API client for Messenger
import { getHttpBaseUrl } from "../config";

export async function fetchChats() {
  const url = `${getHttpBaseUrl()}/chats`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch chats: ${response.status}`);
  }
  return await response.json();
}

export async function fetchChatHistory(chatId) {
  const url = `${getHttpBaseUrl()}/chats/${chatId}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch chat ${chatId}: ${response.status}`);
  }
  return await response.json();
}

export async function markChatRead(chatId) {
  try {
    const url = `${getHttpBaseUrl()}/chats/${chatId}/read`;
    await fetch(url, { method: "POST" });
  } catch (err) {
    console.warn("Failed to mark chat as read:", err.message);
  }
}

export async function uploadImage(imageUri) {
  const url = `${getHttpBaseUrl()}/upload`;

  const formData = new FormData();
  const filename = imageUri.split("/").pop() || "upload.jpg";
  const match = /\.(\w+)$/.exec(filename);
  const type = match ? `image/${match[1].toLowerCase()}` : "image/jpeg";

  formData.append("image", {
    uri: imageUri,
    name: filename,
    type,
  });

  const response = await fetch(url, {
    method: "POST",
    body: formData,
    headers: {
      "Accept": "application/json",
      // Note: Do NOT set Content-Type manually when using FormData in React Native;
      // fetch automatically adds the multipart boundary header.
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Image upload failed (${response.status}): ${errorText}`);
  }

  const result = await response.json();
  return result; // contains { ok: true, url: "/uploads/img-..." }
}

export async function registerPushTokenWithBackend(token, platform = "android") {
  try {
    const url = `${getHttpBaseUrl()}/push-tokens`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, platform }),
    });
    return response.ok;
  } catch (err) {
    console.warn("Error registering push token with backend:", err.message);
    return false;
  }
}
