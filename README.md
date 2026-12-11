# WobbleChat — no-login group chat

Create a room, share its six-character code, and let anyone join. No accounts, email addresses, or passwords are required. The room creator becomes that room's admin.

## Run on Windows / VS Code

1. Install Node.js 18 or newer.
2. Extract the ZIP and open the **WobbleChat** folder in VS Code (the folder containing `package.json`).
3. Open Terminal → New Terminal and run:

   ```powershell
   npm install
   npm start
   ```

4. Open `http://localhost:3000`.
5. Create a room and share its code. Friends visit the same website and join with that code.

## Included features

- Anyone can create a group and become its room admin.
- Six-character invite codes; no login or password.
- Auto-generated funny nicknames or custom display names.
- Funny avatars and individual accent colours.
- Real-time text chat, emoji picker, message replies, reactions, and typing indicator.
- Image, video, audio, document, archive, and other file attachments (25 MB maximum; executable/script files blocked).
- Members can edit/delete their own messages.
- Room admin can view all room messages, edit/delete/pin any message, rename members, remove members, and rename the room.
- Admin audit log records room creation, joins, edits, deletions, pins, profile changes, renames, and removals.
- Online/offline presence, dark/light theme, responsive layout, bouncy interactions, and animated background.
- Browser remembers the current room session on that device.
- JSON-file persistence in `data/rooms.json`.

## Important before sharing publicly

`localhost` is only accessible on your computer. To let friends join from anywhere, deploy the app to a public Node.js host with HTTPS. Anyone who has the room code can join. This is a starter project: for a public production launch, use a managed database, rate limiting, backups, stronger upload scanning, room moderation controls, and secure deployment settings. The admin session token is stored in the browser; do not share the creator's browser session.


## New 3D landing page
The homepage now includes a responsive animated 3D-style hero, CSS mascot, floating chat reactions, a live-chat preview, create/join room forms, feature cards, how-it-works steps, a colour-mood toggle, and a custom SVG favicon. The decorative hero is built with CSS so it stays lightweight and interactive instead of using a flat screenshot.


## Video calls and uploads

- Room members can start a peer-to-peer WebRTC video/audio call from the Video call button.
- Participants can mute/unmute their microphone and adjust remote playback volume.
- Video calls require HTTPS in deployed environments and camera/microphone permission. This starter uses a public STUN server; for reliable calling across restrictive mobile networks, configure a TURN service. Group calls use peer-to-peer connections, so performance decreases as participant count grows.
- File uploads are limited to 200 MB per file. The local upload folder is not durable on ephemeral hosting; use object storage before a public deployment.
- Refreshing restores the current room session. The Back/Home button returns to the landing page and clears that browser's active room session.


## FunTalk tools

- Sticker picker with Comedy, Animals, Things, Marvel-inspired, DC-inspired, Cartoons, Anime, Gaming, and Food categories. These packs use emoji-style reactions rather than bundled franchise artwork.
- Meme maker: choose an image, add top/bottom captions, and send the generated PNG into the current room.
- Local camera effects: Normal, Mono, Retro, Alien, Drama, and Dreamy filters, plus emoji overlays. Camera access starts only after the user presses Start; captured images can be sent to the room. Requires HTTPS when deployed (localhost is also allowed).
- FunTalk prompts: generate a silly conversation prompt and share it in chat.

The meme maker and camera captures use the existing room upload endpoint and therefore inherit its 200 MB server-side file limit.


## Platform creator live monitor

- Open `/creator` to sign in to the private platform-wide creator dashboard.
- In Render, add an environment variable named `CREATOR_PASSWORD` and set a long, unique password. Never put this password in source code or commit it to GitHub.
- The dashboard shows room names/codes, member online status, sent room messages, attachments, and room audit activity. New messages and presence changes stream live.
- It does not capture unsent drafts, private device data, or passwords. Room members are shown a notice that submitted room messages may be viewed by the platform creator and room admins.
- Creator sessions are held in server memory and end when the service restarts.

## Direct room invites and creator room access
- Share invites use `/join/ROOMCODE`; opening the link automatically submits the room code and joins the visitor with an auto-generated nickname (they can change it later).
- The private `/creator` dashboard has an **Open this room** view for every group. It is creator-only and does not require the room code or add the creator as a visible member.
- The visual theme uses an original green/black alien-tech control-room aesthetic inspired by animated sci-fi interfaces; it does not include official Ben 10 characters, logos, or artwork.


## Creator live room access and Omni-inspired theme
- The main WobbleChat interface uses an original green alien-tech / futuristic HUD visual theme inspired by the requested sci-fi aesthetic; it does not use official Ben 10 logos or artwork.
- The private `/creator` dashboard can open any room without a room code or membership. The room inspector refreshes live as new messages, edits, and deletions arrive. This is a creator-only read view, not an ordinary member session.
- Share links use `/join/ROOMCODE` and automatically submit the room code for the invited person.


## Creator portal and direct invites
- The main navigation includes a Creator Portal link at `/creator`. Sign in with `CREATOR_PASSWORD` configured in the hosting environment.
- The creator dashboard lists rooms and lets the platform creator open a read-only live view of any room without joining as a member or entering that room code.
- Room owners can share `/join/ROOMCODE` links; opening the link submits the room code automatically. Regular users still need a valid invitation link or code.
- The main website now uses an original green/black alien-tech visual theme inspired by futuristic animated interfaces; it does not use Ben 10 logos or official character artwork.
