// backend/db.js — SQLite database using better-sqlite3
import Database from "better-sqlite3";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DB_FILE = fileURLToPath(new URL("./chat.db", import.meta.url));
const SEED_FILE = fileURLToPath(new URL("./data/chats.json", import.meta.url));

export const db = new Database(DB_FILE);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS chats (
    id           INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    avatar       TEXT,
    unread_count INTEGER NOT NULL DEFAULT 0,
    is_simulated INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id    INTEGER NOT NULL REFERENCES chats(id),
    sender     TEXT NOT NULL,
    text       TEXT NOT NULL,
    type       TEXT NOT NULL DEFAULT 'text',
    image_url  TEXT,
    time       TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_tokens (
    token      TEXT PRIMARY KEY,
    platform   TEXT,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, id);
`);

// Seed function: seeds contacts and messages if table is empty
export function seedIfEmpty() {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM chats").get();
  if (n > 0) return { seeded: false, chats: n };

  if (!existsSync(SEED_FILE)) {
    throw new Error(`Seed file not found: ${SEED_FILE}. Put your chats.json in backend/data/.`);
  }
  const chats = JSON.parse(readFileSync(SEED_FILE, "utf8"));

  const insertChat = db.prepare(
    "INSERT INTO chats (id, name, avatar, unread_count, is_simulated) VALUES (@id, @name, @avatar, @unreadCount, 1)"
  );
  const insertMsg = db.prepare(
    "INSERT INTO messages (chat_id, sender, text, type, image_url, time, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );

  const seed = db.transaction((list) => {
    let t = Date.now() - list.length * 1000 * 60;
    for (const c of list) {
      insertChat.run({
        id: c.id,
        name: c.name,
        avatar: c.avatar ?? initials(c.name),
        unreadCount: c.unreadCount ?? 0,
      });
      for (const m of c.messages ?? []) {
        insertMsg.run(c.id, m.sender, m.text, m.type ?? "text", m.imageUrl ?? null, m.time ?? "", t++);
      }
    }
  });
  seed(chats);
  return { seeded: true, chats: chats.length };
}

// Queries
export function listChats() {
  return db
    .prepare(
      `SELECT c.id, c.name, c.avatar, c.unread_count AS unreadCount, c.is_simulated AS isSimulated,
              m.text AS lastMessage, m.type AS lastType, m.time AS lastTime, m.sender AS lastSender
         FROM chats c
         LEFT JOIN messages m ON m.id = (SELECT MAX(id) FROM messages WHERE chat_id = c.id)
        ORDER BY COALESCE(m.created_at, 0) DESC`
    )
    .all();
}

export function getChat(chatId) {
  const chat = db
    .prepare("SELECT id, name, avatar, unread_count AS unreadCount, is_simulated AS isSimulated FROM chats WHERE id = ?")
    .get(chatId);
  if (!chat) return null;
  chat.messages = getMessages(chatId);
  return chat;
}

export function getMessages(chatId) {
  return db
    .prepare("SELECT id, chat_id AS chatId, sender, text, type, image_url AS imageUrl, time, created_at AS createdAt FROM messages WHERE chat_id = ? ORDER BY id ASC")
    .all(chatId);
}

export function addMessage(chatId, sender, text, type = "text", imageUrl = null) {
  const time = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const now = Date.now();
  const info = db
    .prepare("INSERT INTO messages (chat_id, sender, text, type, image_url, time, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(chatId, sender, text, type, imageUrl, time, now);

  // If message is from someone else, increment unread_count
  if (sender !== "me") {
    db.prepare("UPDATE chats SET unread_count = unread_count + 1 WHERE id = ?").run(chatId);
  }

  return {
    id: Number(info.lastInsertRowid),
    chatId,
    sender,
    text,
    type,
    imageUrl,
    time,
    createdAt: now,
  };
}

export function setUnread(chatId, count) {
  db.prepare("UPDATE chats SET unread_count = ? WHERE id = ?").run(count, chatId);
}

export function chatExists(chatId) {
  return !!db.prepare("SELECT 1 FROM chats WHERE id = ?").get(chatId);
}

// Push tokens queries
export function savePushToken(token, platform = "android") {
  const now = Date.now();
  db.prepare(
    "INSERT INTO push_tokens (token, platform, updated_at) VALUES (?, ?, ?) ON CONFLICT(token) DO UPDATE SET platform = excluded.platform, updated_at = excluded.updated_at"
  ).run(token, platform, now);
}

export function getAllPushTokens() {
  return db.prepare("SELECT token, platform FROM push_tokens").all();
}

export function deletePushToken(token) {
  db.prepare("DELETE FROM push_tokens WHERE token = ?").run(token);
}

function initials(name = "") {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}
