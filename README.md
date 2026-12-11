# WobbleChat

A playful, responsive, real-time group messaging website.

## Features
- Email/password registration and login.
- Automatically generated funny, unique nicknames.
- Real-time group chat with Socket.IO and online presence.
- Text, emoji, image, video, audio and common document attachments.
- Members can edit/delete their own messages.
- Creator dashboard can inspect, edit and delete messages; rename, disable, re-enable and remove members.
- Creator action log for administrative edits/removals.
- Messages/users persist in a local JSON database.

## Requirements
- Node.js 20 or newer
- npm

## Run locally in VS Code (Windows)
1. Extract this ZIP file.
2. Open the `WobbleChat` folder in VS Code.
3. Open Terminal → New Terminal.
4. Run `npm install`.
5. Copy `.env.example` to `.env`.
   - PowerShell: `Copy-Item .env.example .env`
6. Open `.env` and change `JWT_SECRET` to a long random secret.
7. Change `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Use a strong password of at least 12 characters.
8. Run `npm start`.
9. Open `http://localhost:3000`.

The creator account is created automatically on first start using the `.env` credentials. Keep `.env` private. Do not upload it to GitHub.

## Test the app
- Register a normal account in one browser.
- Open a private/incognito window and register another account.
- Log in as the creator using the email/password from `.env` to open **Creator HQ**.
- Send messages in both windows to test live updates.

## Important before public deployment
This is a runnable starter, not a hardened production service. Before putting it on the public internet:
- Use HTTPS and set `NODE_ENV=production`.
- Replace the JSON file store with a proper database (PostgreSQL/MongoDB) for concurrent writes and scale.
- Add CSRF protection, email verification, password reset, stronger upload scanning, storage quotas, and moderation/retention policies.
- Store uploads in private object storage and serve them safely; configure backups.
- Keep creator credentials and `JWT_SECRET` in your hosting provider's secret manager.
- Creator powers are intentionally broad. Use them transparently and retain the action log; users should be informed that the creator can moderate messages and profile names.

## Storage
- `data/wobblechat.json`: accounts, messages and creator action log.
- `uploads/`: uploaded attachments.
Back up both folders. They are excluded from Git by default.
