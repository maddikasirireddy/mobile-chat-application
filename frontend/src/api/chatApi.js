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

export function uploadImage(imageUri) {
  return new Promise((resolve, reject) => {
    if (!imageUri) {
      return reject(new Error("No image URI provided"));
    }

    const url = `${getHttpBaseUrl()}/upload`;

    // Extract clean filename and MIME type
    let rawFilename = imageUri.split("/").pop() || `upload-${Date.now()}.jpg`;
    if (rawFilename.includes("?")) {
      rawFilename = rawFilename.split("?")[0];
    }
    const extMatch = /\.(\w+)$/.exec(rawFilename);
    const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";

    const mimeTypes = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      gif: "image/gif",
    };
    const type = mimeTypes[ext] || "image/jpeg";
    const filename = rawFilename.includes(".") ? rawFilename : `${rawFilename}.${ext}`;

    const formData = new FormData();
    formData.append("image", {
      uri: imageUri,
      name: filename,
      type,
    });

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.timeout = 30000;

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const result = JSON.parse(xhr.responseText);
          if (result && result.url) {
            resolve(result);
          } else {
            reject(new Error("Server response did not include an image URL."));
          }
        } catch (e) {
          reject(new Error(`Invalid JSON response from server (${xhr.status}): ${xhr.responseText}`));
        }
      } else {
        let errorMsg = `Server error (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed && parsed.error) errorMsg = parsed.error;
        } catch {}
        reject(new Error(errorMsg));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Network error during image upload. Check that your backend server is running and phone is on the same Wi-Fi."
        )
      );
    };

    xhr.ontimeout = () => {
      reject(new Error("Image upload timed out after 30 seconds."));
    };

    // React Native's XMLHttpRequest natively handles { uri, name, type } multipart uploads
    xhr.send(formData);
  });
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
