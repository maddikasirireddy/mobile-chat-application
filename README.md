# Messenger — React Native Mobile Application

A full-stack, cross-platform mobile messaging application built for the **College Application & System Development** assignment. The application focuses on mobile UI, navigation, native device APIs, persistent local storage, and real-time communication.

---

## 1. Project Overview & Architecture

The project is structured into two clean, self-contained directories:

- **`backend/`**: Node.js Express REST API, WebSocket server (`ws`), SQLite database (`better-sqlite3`), image file uploads (`multer`), and remote push notification dispatcher (`expo-server-sdk`).
- **`frontend/`**: React Native mobile client built with Expo, React Navigation (Native Stack + Bottom Tabs), Expo Camera (`CameraView`), Expo ImagePicker, Expo Haptics, Expo Notifications (FCM ready), and persistent offline caching with `@react-native-async-storage/async-storage`.

```
mobile application/
├── backend/
│   ├── server.js               # REST + WebSocket + Multer + Expo Push dispatcher
│   ├── db.js                   # SQLite database schema, queries & seed logic
│   ├── reset.js                # Database reset script
│   ├── package.json            # Backend dependencies
│   ├── test_backend.py         # Automated API & media test suite
│   ├── .env.example            # Backend environment variables
│   ├── data/
│   │   └── chats.json          # Initial seed contacts and conversation history
│   └── uploads/                # Persistent directory for uploaded image messages
│
├── frontend/
│   ├── App.js                  # Root component (Tabs, Stack & Push Listeners)
│   ├── app.json                # Expo application configuration & native permissions
│   ├── eas.json                # EAS development & preview build profiles
│   ├── index.js                # Expo root registry
│   ├── package.json            # Frontend Expo SDK 58 dependencies
│   ├── .env.example            # Frontend environment variables
│   ├── assets/                 # App icons, splash screens, and adaptive icons
│   └── src/
│       ├── config.js           # Central server host, LAN IP & endpoint resolvers
│       ├── api/
│       │   └── chatApi.js      # REST API client (fetch chats, history, image upload)
│       ├── storage/
│       │   └── chatStorage.js  # AsyncStorage helpers (drafts, cached chats & messages)
│       ├── services/
│       │   └── notificationService.js # Expo Notifications, Android channels & Haptics
│       ├── components/
│       │   ├── ChatItem.js     # Chat list conversation row with avatar & unread badge
│       │   ├── MessageBubble.js# Text & image bubbles with full-screen viewer
│       │   └── InputToolbar.js # Text input bar with Camera, Gallery & Send buttons
│       └── screens/
│           ├── ChatListScreen.js       # Conversations list, search, pull-to-refresh
│           ├── IndividualChatScreen.js # Real-time conversation, WebSocket & attachments
│           ├── CameraScreen.js         # In-app CameraView capture, flip & preview
│           └── SettingsScreen.js       # Push token, permission state & server config
│
├── references/                 # Lecture reference repositories (Read-only)
└── README.md                   # Complete documentation
```

---

## 2. Key Features Implemented

### 📱 Mobile UI & Navigation
- **Dual Navigators:**
  - **Bottom Tab Navigator:** `Chats` (conversations overview) and `Settings` (profile, device token & server configuration).
  - **Native Stack Navigator:** High-performance native transitions into `IndividualChat` and in-app modal `CameraScreen`.
- **Chat List Screen:** Search filter, dynamic colored initials avatars, last message preview (text or 📷 photo), timestamps, unread notification badges, pull-to-refresh, empty and offline states.
- **Individual Conversation Screen:** Distinct incoming vs. outgoing speech bubbles, message delivery timestamps, auto-scroll to latest message on receive, keyboard avoidance (`KeyboardAvoidingView`), and live typing indicator (`[Name] is typing…`).
- **Simulated Demo Contacts:** Contacts are clearly tagged as `Demo` with automated conversational responses (600ms typing delay, 1800ms response) for self-contained demonstration.

### 📷 Device APIs & Platform Features
- **In-App Camera (`expo-camera`):**
  - Integrated via the modern `CameraView` API.
  - Direct camera permission requests with custom educational explanation.
  - Flash toggle (`on` / `off`), front/rear camera flip (`facing: "front" | "back"`).
  - Photo capture preview with "Retake" or "Send Photo" options.
  - Opened directly from conversation attachment toolbar.
- **Photo Library (`expo-image-picker`):**
  - Gallery selection with aspect ratio preservation and size optimization.
- **Tactile Haptic Feedback (`expo-haptics`):**
  - Physical vibration feedback on sending messages, taking photos, and copying tokens.
- **Persistent Local Storage (`@react-native-async-storage/async-storage`):**
  - **Message Drafts:** Unsent messages are saved per-conversation (`draft:${chatId}`) and automatically restored upon reopening.
  - **Offline Message Cache:** Entire conversation history is cached locally (`messages:${chatId}`). If the backend is offline or unreachable, messages remain visible to the user.
  - **Offline Conversation Cache:** Contact lists and unread status survive app restarts.

### 🔔 Remote Push Notifications
- **Expo Notifications & Android Notification Channels:**
  - Android notification channel created with ID `default`, `MAX` priority, vibration pattern `[0, 250, 250, 250]`, and default notification sound.
  - Foreground notification presentation handler configured.
- **Device Token Registration:**
  - Real device check via `expo-device`.
  - Expo Push Token generated via `getExpoPushTokenAsync()` and registered on the backend via `POST /push-tokens`.
  - Token is displayed on the Settings screen with a single-tap **Copy Token** button.
- **Server-Side Push Dispatch (`expo-server-sdk`):**
  - When a message or simulated reply is generated, the backend automatically dispatches a push notification with payload `{ chatId, name }`.
- **Notification Response & Cold-Start Navigation:**
  - Tapping a notification opens the app and directly navigates into the relevant conversation using `navigationRef`.
  - Cold starts (when app is launched from closed state by a notification) are caught via `Notifications.getLastNotificationResponseAsync()`.

---

## 3. Installation & Local Development Setup

### Prerequisites
- Node.js (v18, v20, v22, or v24 recommended)
- npm or bun
- Expo Go on your physical Android/iOS phone (or an emulator/simulator)

### Step 1: Start the Backend Server

```bash
cd backend
npm install
npm start
```

The server will print its active endpoints and local LAN IP addresses:
```
=============================================
  Messenger Backend is running
  Database: chat.db (seeded 120 chats)
  Auto-reply: ON (Simulated demo mode)
---------------------------------------------
  Local host:    http://localhost:3001/chats
  From phone:    http://192.168.1.X:3001/chats
  WebSocket:     ws://192.168.1.X:3001/ws
=============================================
```

To re-seed the SQLite database from `backend/data/chats.json`:
```bash
npm run reset
```

### Step 2: Start the Frontend Mobile Client

In a separate terminal window:
```bash
cd frontend
npm install
npx expo start
```

Scan the QR code with:
- **Android:** Expo Go app
- **iOS:** Default Camera app (opens Expo Go)

---

## 4. Connecting a Physical Phone to Your Backend

When testing on a physical phone, `localhost` refers to the phone itself, not your laptop.

1. Connect your phone and your laptop to the **same Wi-Fi network**.
2. Find your laptop's local IP address (printed on backend startup, e.g. `192.168.1.15`).
3. In `frontend/src/config.js`, set `LAN_HOST = "192.168.1.15:3001";` (or update it live in the app's **Settings** tab under *Backend Server*).
4. Save and reload the app in Expo Go.

---

## 5. Firebase Cloud Messaging (FCM) & EAS Build Setup

To create an installable standalone Android APK or production development client with remote Firebase push notifications:

### Step 5.1: Firebase Console Setup
1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a new project (e.g. `messenger-mobile-app`).
2. Add an **Android app**:
   - Android package name: `com.college.messenger` (must match `android.package` in `frontend/app.json`).
3. Download the generated `google-services.json` file.
4. Place `google-services.json` into the `frontend/` directory.
5. In `frontend/app.json`, enable the Google Services file under `expo.android`:
   ```json
   "android": {
     "package": "com.college.messenger",
     "googleServicesFile": "./google-services.json"
   }
   ```
6. In Firebase Console, go to **Project Settings** → **Service accounts** → click **Generate new private key**. Save this JSON file securely (do not commit it).

### Step 5.2: Expo Application Services (EAS) Setup
1. Log in to your Expo account:
   ```bash
   npx eas-cli login
   ```
2. Initialize EAS in the `frontend/` directory:
   ```bash
   cd frontend
   npx eas-cli init
   ```
3. Upload your Firebase Cloud Messaging credentials to Expo:
   ```bash
   npx eas-cli credentials
   ```
   Select `Android` → `Google Service Account Key` and upload the Firebase private key downloaded in Step 5.1.
4. Build a standalone Android APK using the configured `preview` profile in `eas.json`:
   ```bash
   npx eas-cli build --platform android --profile preview
   ```
5. Download and install the generated `.apk` on your Android device.

---

## 6. Backend API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Server health check and API endpoint catalog |
| `GET` | `/chats` | Returns all conversations with latest message, unread count & avatars |
| `GET` | `/chats/:id` | Returns single conversation with full message history |
| `POST` | `/chats/:id/read` | Marks a conversation as read (`unread_count = 0`) |
| `POST` | `/chats/:id/messages` | REST fallback to post a text or image message |
| `POST` | `/upload` | Multipart form upload (`image` field, max 5MB, JPEG/PNG/WEBP/GIF) |
| `GET` | `/uploads/:filename` | Serves uploaded images statically |
| `POST` | `/push-tokens` | Registers an Expo push token `{ token, platform }` |
| `GET` | `/push-tokens` | Lists all registered push tokens |
| `POST` | `/test-push` | Dispatches a test notification to all registered push tokens |
| `WS` | `/ws` | WebSocket endpoint for real-time bi-directional messaging |

### WebSocket Protocol (`ws://<host>:3001/ws`)

**Client → Server:**
```json
// Send a text message
{ "type": "send", "chatId": 1, "text": "Hello there!", "messageType": "text", "clientTempId": "temp_123" }

// Send an image message
{ "type": "send", "chatId": 1, "imageUrl": "/uploads/img-123.jpg", "messageType": "image", "clientTempId": "temp_456" }

// Broadcast typing indicator
{ "type": "typing", "chatId": 1 }
```

**Server → Client:**
```json
// New message broadcast (sent to all clients)
{ "type": "message", "chatId": 1, "message": { "id": 5, "sender": "Aman", "text": "Hi!", "time": "02:15 PM", "clientTempId": "temp_123" } }

// Typing broadcast
{ "type": "typing", "chatId": 1, "from": "Aman" }
```

---

## 7. Architectural Comparison: REST Fetching vs. WebSocket Push Updates

The Messenger application deliberately adopts a **hybrid network architecture** aligning with industry best practices:

| Feature / Responsibility | REST API (HTTP) | WebSockets (WS) |
| :--- | :--- | :--- |
| **Primary Role** | Stateless CRUD, initialization & large payloads | Stateful, low-latency duplex real-time streaming |
| **Initial Load & History** | `GET /chats`, `GET /chats/:id` fetches full conversation history paginated or in bulk | Inefficient for cold-start historical retrieval |
| **Binary Media Uploads** | `POST /upload` with multipart `FormData` via native `XMLHttpRequest` (handles streaming files up to 5MB) | Binary WS requires frame chunking or Base64 (33% payload overhead); avoided |
| **Real-time Delivery** | High latency (requires periodic polling or long-polling, draining battery & bandwidth) | Instant broadcast (`< 50ms`) across all active sockets |
| **Presence & Ephemeral State**| High overhead for ephemeral typing indicators | `type: "typing"` broadcast instantly with automatic 3-second expiration |
| **Offline Synchronization** | Pull-to-refresh (`onRefresh`) and re-focus fetch updates SQLite state | Re-establishes socket connection on reconnect (`ws://...`) |
| **Message Deduplication** | Idempotent updates with `clientTempId` and database primary key | Broadcast includes `clientTempId` allowing client to correlate optimistic state |

---

## 8. Verification & Testing Report

### Automated Test Suite (`node backend/test_comprehensive.js`)
- ✅ Server health check: **PASSED** (`200 OK`)
- ✅ Chats retrieval: **PASSED** (120 chats loaded)
- ✅ Message history retrieval: **PASSED**
- ✅ Read status update: **PASSED**
- ✅ Push token registration: **PASSED**
- ✅ Multipart image upload: **PASSED** (Stored in `uploads/`)
- ✅ Static image serving: **PASSED** (`200 OK`)
- ✅ Invalid image rejection: **PASSED** (`400 Bad Request` on non-image files)
- ✅ WebSocket connection: **PASSED** (`ws://localhost:3001/ws`)
- ⚠️ ESLint verification: **SKIPPED** (network connectivity prevented npm registry access).

### Frontend Bundle & Dependency Tests
- ✅ Dependency compatibility: **PASSED** (`npx expo-doctor` 20/20 checks passed)
- ✅ Metro Bundler Android Compilation: **PASSED** (`npx expo export` bundled 1,024 modules)
- ✅ Metro Bundler iOS Compilation: **PASSED** (`npx expo export` bundled 980 modules)

### Physical Device Testing Status (Samsung Android Device)
- ✅ **Application Startup**: Opens reliably through Expo Go without runtime errors.
- ✅ **Chat List & Search**: Contact list, live search filter, avatars, and unread badges operational.
- ✅ **Individual Chat Navigation**: Fluid navigation into conversations; contact details preserved.
- ✅ **Camera Capture & Upload**: In-app camera captures and sends images reliably.
- ✅ **Gallery Selection & Upload**: In-app attachment preview with Send/Cancel confirms and uploads images via native XHR.
- ✅ **Keyboard Composer Visibility**: Android keyboard no longer hides the message composer; layout adjusts correctly.

---

## 9. Known Limitations & Deployment Considerations

1. **Local SQLite Persistence on Ephemeral Cloud Hosting:**
   - On free serverless or ephemeral container platforms (such as Render, Vercel, or Heroku without persistent volumes), the local SQLite database (`chat.db`) and `uploads/` folder will reset whenever the server restarts or deploys. For production deployment, use a VPS with a persistent disk, AWS S3 / Cloudinary for images, or a managed database.
2. **Push Notifications in Standard Expo Go:**
   - Since Expo SDK 51/52+, remote Firebase notifications require native credentials and must be tested using an **EAS Development Build** or standalone APK (`eas build --profile preview`). In standard Expo Go, device permissions can be tested, but remote FCM push tokens require the EAS build.
3. **Local Wi-Fi Firewalls:**
   - Some university or public Wi-Fi networks block client-to-client communication between laptops and phones. If your phone cannot connect to your laptop's IP, connect both devices to a mobile hotspot.

## 10. Final Android APK Release
- **Application version:** 1.0.0
- **Platform:** Android
- **Build profile:** preview
- **Build status:** Successfully completed
- **Application source commit:** 97c23b4ce2790610b30ab935314154d924300d77
- **Google Drive APK:** https://drive.google.com/file/d/1SLWOiubT1urMi20_Y3fGYK3ymLvX-yt5/view?usp=sharing
- **EAS build URL:** https://expo.dev/accounts/sirireddym/projects/messenger/builds/8cc743a3-e39f-48ee-b08c-a305aecb3475

