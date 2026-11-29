// backend/server.js — REST + WebSocket + Media + Push Notification chat server
import express from "express";
import cors from "cors";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { WebSocketServer } from "ws";
import multer from "multer";
import { Expo } from "expo-server-sdk";
import {
  seedIfEmpty,
  listChats,
  getChat,
  addMessage,
  setUnread,
  chatExists,
  savePushToken,
  getAllPushTokens,
  deletePushToken,
} from "./db.js";

const PORT = Number(process.env.PORT) || 3001;
const AUTO_REPLY = process.env.AUTO_REPLY !== "false"; // Simulated automated replies for demo contacts

// ---------- Initialize Database ----------
const seed = seedIfEmpty();

// ---------- Ensure uploads folder exists ----------
const UPLOAD_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// ---------- Multer Storage Configuration ----------
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `img-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
  if (allowedTypes.includes(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only JPEG, PNG, WEBP and GIF are allowed."));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
});

// ---------- Expo Push Notification Service ----------
const expo = new Expo();

export async function sendPushNotification({ title, body, data = {} }) {
  const records = getAllPushTokens();
  if (!records || records.length === 0) {
    console.log("[Push] No registered push tokens found to deliver notification.");
    return;
  }

  const messages = [];
  for (const { token } of records) {
    if (!Expo.isExpoPushToken(token)) {
      console.warn(`[Push] Token ${token} is not a valid Expo push token. Pruning.`);
      deletePushToken(token);
      continue;
    }
    messages.push({
      to: token,
      sound: "default",
      channelId: "default",
      title: title || "New Message",
      body: body || "",
      data,
      priority: "high",
    });
  }

  const chunks = expo.chunkPushNotifications(messages);
  for (const chunk of chunks) {
    try {
      const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
      console.log("[Push] Tickets received:", ticketChunk);
    } catch (error) {
      console.error("[Push] Error sending push notification chunk:", error);
    }
  }
}

// ---------- Express Application ----------
const app = express();
app.use(cors());
app.use(express.json());

// Serve uploaded images statically
app.use("/uploads", express.static(UPLOAD_DIR));

// Root Health Check
app.get("/", (_req, res) => {
  res.json({
    ok: true,
    name: "Messenger Backend",
    version: "1.0.0",
    endpoints: [
      "GET /chats",
      "GET /chats/:id",
      "POST /chats/:id/read",
      "POST /chats/:id/messages",
      "POST /upload",
      "POST /push-tokens",
      "GET /push-tokens",
      "POST /test-push",
      `ws://<host>:${PORT}/ws`,
    ],
  });
});

// Chats overview
app.get("/chats", (_req, res) => {
  try {
    const chats = listChats();
    res.json(chats);
  } catch (err) {
    console.error("Error fetching chats:", err);
    res.status(500).json({ error: "Failed to fetch chats" });
  }
});

// Get individual chat with all messages
app.get("/chats/:id", (req, res) => {
  const chatId = Number(req.params.id);
  if (isNaN(chatId)) return res.status(400).json({ error: "Invalid chat ID" });

  const chat = getChat(chatId);
  if (!chat) return res.status(404).json({ error: "Chat not found" });
  res.json(chat);
});

// Mark chat as read
app.post("/chats/:id/read", (req, res) => {
  const chatId = Number(req.params.id);
  if (isNaN(chatId) || !chatExists(chatId)) {
    return res.status(404).json({ error: "Chat not found" });
  }
  setUnread(chatId, 0);
  res.json({ ok: true, chatId });
});

// REST alternative to send a message
app.post("/chats/:id/messages", (req, res) => {
  const chatId = Number(req.params.id);
  if (isNaN(chatId) || !chatExists(chatId)) {
    return res.status(404).json({ error: "Chat not found" });
  }

  const { text, type = "text", imageUrl = null, clientTempId = null } = req.body;
  if (type === "text" && (!text || !text.trim())) {
    return res.status(400).json({ error: "Message text cannot be empty" });
  }
  if (type === "image" && !imageUrl) {
    return res.status(400).json({ error: "Image URL is required for image messages" });
  }

  // Idempotency check for retries
  if (clientTempId && recentClientTempIds.has(`${chatId}:${clientTempId}`)) {
    const existing = recentClientTempIds.get(`${chatId}:${clientTempId}`);
    return res.json({ ok: true, message: existing, deduplicated: true });
  }

  const message = addMessage(chatId, "me", (text || "").trim(), type, imageUrl);
  if (clientTempId) {
    message.clientTempId = clientTempId;
    rememberClientTempId(chatId, clientTempId, message);
  }
  const chat = getChat(chatId);
  broadcast({
    type: "message",
    chatId,
    chatName: chat?.name,
    chatAvatar: chat?.avatar,
    isSimulated: chat?.isSimulated,
    message,
  });
  res.json({ ok: true, message });
});

// Image Upload Endpoint
app.post("/upload", (req, res) => {
  upload.single("image")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ error: "File too large. Maximum size is 5MB." });
      }
      return res.status(400).json({ error: err.message });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ error: "No image file provided." });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    res.json({
      ok: true,
      url: fileUrl,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });
  });
});

// Register Expo Push Token
app.post("/push-tokens", (req, res) => {
  const { token, platform } = req.body;
  if (!token || typeof token !== "string") {
    return res.status(400).json({ error: "Valid push token is required" });
  }

  savePushToken(token, platform || "unknown");
  console.log(`[Push] Token registered successfully: ${token} (${platform})`);
  res.json({ ok: true, message: "Token registered successfully" });
});

// View registered push tokens
app.get("/push-tokens", (_req, res) => {
  const tokens = getAllPushTokens();
  res.json({ count: tokens.length, tokens });
});

// Trigger a test push notification
app.post("/test-push", async (req, res) => {
  const { title = "Messenger Test Notification", body = "This is a test notification from your Messenger backend!" } = req.body;
  await sendPushNotification({ title, body, data: { test: true } });
  res.json({ ok: true, message: "Test notification dispatched" });
});

// ---------- WebSocket Server ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function broadcast(payload) {
  const data = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) {
      client.send(data);
    }
  }
}

// ---------- Idempotency & Context-Aware Auto-Reply Helpers ----------
const recentClientTempIds = new Map();

function rememberClientTempId(chatId, clientTempId, message) {
  if (!clientTempId) return;
  const key = `${chatId}:${clientTempId}`;
  recentClientTempIds.set(key, message);
  if (recentClientTempIds.size > 500) {
    const firstKey = recentClientTempIds.keys().next().value;
    recentClientTempIds.delete(firstKey);
  }
}

const FALLBACK_REPLIES = [
  "Sounds good!",
  "Got it, thanks for letting me know.",
  "Let me check and get back to you.",
  "Great, let's catch up soon!",
];

function generateSmartReply(text = "", messageType = "text") {
  if (messageType === "image") {
    return "Nice photo! Thanks for sharing.";
  }
  const lower = text.toLowerCase();
  if (/^(hi|hey|hello|yo|good morning|good evening)\b/.test(lower)) {
    return "Hey! How is your day going?";
  }
  if (lower.includes("how are you")) {
    return "I'm doing great, thanks! How about you?";
  }
  if (lower.includes("thank")) {
    return "You're welcome! Anytime.";
  }
  if (lower.includes("meet") || lower.includes("class") || lower.includes("time") || lower.includes("when")) {
    return "Let's catch up right after class!";
  }
  if (lower.includes("photo") || lower.includes("pic") || lower.includes("image")) {
    return "Sure, send it over!";
  }
  if (lower.includes("ok") || lower.includes("okay") || lower.includes("cool") || lower.includes("sure")) {
    return "Awesome 👍";
  }
  if (lower.includes("?")) {
    return "Good question — let me check and tell you shortly.";
  }
  return FALLBACK_REPLIES[Math.floor(Math.random() * FALLBACK_REPLIES.length)];
}

wss.on("connection", (socket) => {
  socket.send(JSON.stringify({ type: "hello", message: "Connected to Messenger chat server" }));

  socket.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const chatId = Number(msg.chatId);
    if (!chatExists(chatId)) {
      socket.send(JSON.stringify({ type: "error", error: `Chat ${msg.chatId} not found` }));
      return;
    }

    if (msg.type === "typing") {
      broadcast({ type: "typing", chatId, from: "me" });
      return;
    }

    if (msg.type === "send") {
      const messageType = msg.messageType || "text";
      const text = String(msg.text ?? "").trim();
      const imageUrl = msg.imageUrl || null;
      const clientTempId = msg.clientTempId || null;

      if (messageType === "text" && !text) return;
      if (messageType === "image" && !imageUrl) return;

      const chat = getChat(chatId);

      // Idempotency check: if this clientTempId was already persisted, re-broadcast ACK without duplicating
      if (clientTempId && recentClientTempIds.has(`${chatId}:${clientTempId}`)) {
        const existing = recentClientTempIds.get(`${chatId}:${clientTempId}`);
        socket.send(
          JSON.stringify({
            type: "message",
            chatId,
            chatName: chat?.name,
            chatAvatar: chat?.avatar,
            isSimulated: chat?.isSimulated,
            message: existing,
          })
        );
        return;
      }

      // 1. Save sender message
      const message = addMessage(chatId, "me", text, messageType, imageUrl);
      if (clientTempId) {
        message.clientTempId = clientTempId;
        rememberClientTempId(chatId, clientTempId, message);
      }
      // 2. Broadcast to all clients
      broadcast({
        type: "message",
        chatId,
        chatName: chat?.name,
        chatAvatar: chat?.avatar,
        isSimulated: chat?.isSimulated,
        message,
      });

      // 3. Simulated reply from demo contacts
      if (AUTO_REPLY) {
        const from = chat.name.split(" ")[0];

        // Broadcast typing indicator after 600ms
        setTimeout(() => broadcast({ type: "typing", chatId, from }), 600);

        // Send simulated reply after 1800ms
        setTimeout(async () => {
          const replyText = generateSmartReply(text, messageType);
          const reply = addMessage(chatId, from, replyText, "text", null);
          broadcast({
            type: "message",
            chatId,
            chatName: chat.name,
            chatAvatar: chat.avatar,
            isSimulated: chat.isSimulated,
            message: reply,
          });

          // Trigger push notification to user's phone for simulated reply
          await sendPushNotification({
            title: chat.name,
            body: replyText,
            data: {
              chatId: String(chatId),
              name: chat.name,
              avatar: chat.avatar,
              isSimulated: chat.isSimulated,
            },
          });
        }, 1800);
      }
    }
  });
});

// ---------- LAN IP Detection & Server Startup ----------
function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
}

server.listen(PORT, "0.0.0.0", () => {
  const ips = lanAddresses();
  console.log("\n=============================================");
  console.log("  Messenger Backend is running");
  console.log(`  Database: chat.db (${seed.seeded ? `seeded ${seed.chats} chats` : `${seed.chats} chats loaded`})`);
  console.log(`  Auto-reply: ${AUTO_REPLY ? "ON (Simulated demo mode)" : "OFF"}`);
  console.log("---------------------------------------------");
  console.log(`  Local host:    http://localhost:${PORT}/chats`);
  for (const ip of ips) {
    console.log(`  From phone:    http://${ip}:${PORT}/chats`);
    console.log(`  WebSocket:     ws://${ip}:${PORT}/ws`);
  }
  console.log("=============================================\n");
});
