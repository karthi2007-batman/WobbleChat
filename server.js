require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 2e6 });
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 24) {
  console.error("Set JWT_SECRET in .env to a random string of at least 24 characters.");
  process.exit(1);
}
const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, "wobblechat.json");
const MAX_UPLOAD = Math.max(1, Number(process.env.MAX_UPLOAD_MB || 15)) * 1024 * 1024;

const adjectives = ["Wiggly", "Noodle", "Sleepy", "Spicy", "Turbo", "Cosmic", "Goofy", "Pickle", "Bouncy", "Sneaky", "Tiny", "Dramatic"];
const nouns = ["Potato", "Penguin", "Muffin", "Ninja", "Duck", "Pancake", "Goblin", "Banana", "Koala", "Wizard", "Toast", "Llama"];
const makeNick = () => `${adjectives[crypto.randomInt(adjectives.length)]}${nouns[crypto.randomInt(nouns.length)]}${crypto.randomInt(10, 9999)}`;
const id = () => crypto.randomUUID();
const readDB = () => {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
  catch { return { users: [], messages: [], audit: [] }; }
};
let db = readDB();
function saveDB() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
function audit(actor, action, target, detail = "") {
  db.audit.unshift({ id: id(), actor: actor.username, action, target, detail, at: new Date().toISOString() });
  db.audit = db.audit.slice(0, 500);
  saveDB();
}
const publicUser = u => ({ id: u.id, username: u.username, avatar: u.avatar, role: u.role, online: Boolean(u.online), createdAt: u.createdAt });
const publicMessage = m => ({ ...m });
const tokenFor = u => jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: "7d" });
function auth(req, res, next) {
  const token = req.cookies.wobble_token || (req.headers.authorization || "").replace(/^Bearer /, "");
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.users.find(u => u.id === payload.id && !u.disabled);
    if (!user) return res.status(401).json({ error: "Please sign in again." });
    req.user = user; next();
  } catch { return res.status(401).json({ error: "Please sign in." }); }
}
const adminOnly = (req, res, next) => req.user.role === "admin" ? next() : res.status(403).json({ error: "Creator access required." });
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 35, standardHeaders: true, legacyHeaders: false }));

// Create the first creator account from environment variables.
async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email || password.length < 12) {
    console.warn("Creator account not seeded: set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) in .env.");
    return;
  }
  if (db.users.some(u => u.role === "admin")) return;
  db.users.push({
    id: id(), email, passwordHash: await bcrypt.hash(password, 12),
    username: "WobbleBoss", avatar: "👑", role: "admin", online: false,
    createdAt: new Date().toISOString(), disabled: false
  });
  saveDB();
  console.log(`Creator account ready: ${email}`);
}

app.post("/api/auth/register", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email." });
  if (password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });
  if (db.users.some(u => u.email === email)) return res.status(409).json({ error: "That email already has an account." });
  let username = makeNick();
  while (db.users.some(u => u.username.toLowerCase() === username.toLowerCase())) username = makeNick();
  const user = { id: id(), email, passwordHash: await bcrypt.hash(password, 12), username, avatar: ["🤪","🐸","🍕","🦆","🛸","🐙"][crypto.randomInt(6)], role: "user", online: false, createdAt: new Date().toISOString(), disabled: false };
  db.users.push(user); saveDB();
  res.cookie("wobble_token", tokenFor(user), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 86400000 });
  res.json({ user: publicUser(user) });
});
app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = db.users.find(u => u.email === email);
  if (!user || user.disabled || !(await bcrypt.compare(String(req.body.password || ""), user.passwordHash))) return res.status(401).json({ error: "Email or password is incorrect." });
  res.cookie("wobble_token", tokenFor(user), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 86400000 });
  res.json({ user: publicUser(user) });
});
app.post("/api/auth/logout", (req, res) => { res.clearCookie("wobble_token"); res.json({ ok: true }); });
app.get("/api/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));
app.get("/api/messages", auth, (req, res) => res.json({ messages: db.messages.slice(-250).map(publicMessage), users: db.users.filter(u => !u.disabled).map(publicUser) }));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase().slice(0, 10)}`)
});
const upload = multer({
  storage, limits: { fileSize: MAX_UPLOAD },
  fileFilter: (_req, file, cb) => {
    const allowed = /^(image\/|video\/|audio\/|application\/pdf|text\/plain|application\/zip|application\/vnd\.|application\/msword)/.test(file.mimetype);
    cb(allowed ? null : new Error("This file type is not allowed."), allowed);
  }
});
app.post("/api/upload", auth, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a file first." });
  res.json({ file: { url: `/uploads/${req.file.filename}`, name: path.basename(req.file.originalname), type: req.file.mimetype, size: req.file.size } });
});
app.post("/api/messages", auth, (req, res) => {
  const body = String(req.body.body || "").trim().slice(0, 4000);
  const attachment = req.body.attachment && typeof req.body.attachment === "object" ? req.body.attachment : null;
  if (!body && !attachment) return res.status(400).json({ error: "Write a message or attach a file." });
  const message = { id: id(), userId: req.user.id, username: req.user.username, avatar: req.user.avatar, body, attachment, createdAt: new Date().toISOString(), editedAt: null, editedByAdmin: false };
  db.messages.push(message); db.messages = db.messages.slice(-1000); saveDB();
  io.emit("message:new", publicMessage(message));
  res.json({ message });
});
app.patch("/api/messages/:messageId", auth, (req, res) => {
  const m = db.messages.find(x => x.id === req.params.messageId);
  if (!m) return res.status(404).json({ error: "Message not found." });
  if (m.userId !== req.user.id && req.user.role !== "admin") return res.status(403).json({ error: "You can only edit your own messages." });
  const body = String(req.body.body || "").trim().slice(0, 4000);
  if (!body) return res.status(400).json({ error: "Message cannot be empty." });
  m.body = body; m.editedAt = new Date().toISOString(); m.editedByAdmin = req.user.role === "admin" && m.userId !== req.user.id;
  if (m.editedByAdmin) audit(req.user, "Edited message", m.id, `Original author: ${m.username}`);
  saveDB(); io.emit("message:updated", publicMessage(m)); res.json({ message: m });
});
app.delete("/api/messages/:messageId", auth, (req, res) => {
  const index = db.messages.findIndex(x => x.id === req.params.messageId);
  if (index < 0) return res.status(404).json({ error: "Message not found." });
  const m = db.messages[index];
  if (m.userId !== req.user.id && req.user.role !== "admin") return res.status(403).json({ error: "You can only delete your own messages." });
  db.messages.splice(index, 1);
  if (req.user.role === "admin" && m.userId !== req.user.id) audit(req.user, "Deleted message", m.id, `Original author: ${m.username}`);
  saveDB(); io.emit("message:deleted", { id: m.id }); res.json({ ok: true });
});

// Creator controls: rename users, change avatar, disable accounts, inspect activity.
app.get("/api/admin/overview", auth, adminOnly, (req, res) => res.json({
  users: db.users.map(publicUser), messages: db.messages.slice(-300).reverse(), audit: db.audit.slice(0, 100)
}));
app.patch("/api/admin/users/:userId", auth, adminOnly, (req, res) => {
  const u = db.users.find(x => x.id === req.params.userId);
  if (!u || u.role === "admin") return res.status(404).json({ error: "User not found." });
  if (typeof req.body.username === "string") {
    const name = req.body.username.trim().replace(/\s+/g, " ").slice(0, 24);
    if (name.length < 2) return res.status(400).json({ error: "Name must have at least 2 characters." });
    if (db.users.some(x => x.id !== u.id && x.username.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: "That nickname is already in use." });
    u.username = name;
    db.messages.filter(m => m.userId === u.id).forEach(m => { m.username = name; });
    audit(req.user, "Renamed user", u.id, name);
  }
  if (typeof req.body.disabled === "boolean") {
    u.disabled = req.body.disabled;
    audit(req.user, u.disabled ? "Disabled user" : "Re-enabled user", u.id, u.username);
  }
  saveDB(); io.emit("users:updated", db.users.filter(x => !x.disabled).map(publicUser)); res.json({ user: publicUser(u) });
});
app.delete("/api/admin/users/:userId", auth, adminOnly, (req, res) => {
  const u = db.users.find(x => x.id === req.params.userId);
  if (!u || u.role === "admin") return res.status(404).json({ error: "User not found." });
  db.messages = db.messages.filter(m => m.userId !== u.id);
  db.users = db.users.filter(x => x.id !== u.id);
  audit(req.user, "Removed user and messages", u.id, u.username);
  saveDB(); io.emit("users:updated", db.users.filter(x => !x.disabled).map(publicUser)); io.emit("messages:refresh");
  res.json({ ok: true });
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.headers.cookie?.split(";").map(x => x.trim()).find(x => x.startsWith("wobble_token="))?.split("=").slice(1).join("=");
    const payload = jwt.verify(decodeURIComponent(token || ""), JWT_SECRET);
    const user = db.users.find(u => u.id === payload.id && !u.disabled);
    if (!user) return next(new Error("Not signed in"));
    socket.user = user; next();
  } catch { next(new Error("Not signed in")); }
});
io.on("connection", socket => {
  socket.user.online = true; saveDB();
  io.emit("presence:update", db.users.filter(u => !u.disabled).map(publicUser));
  socket.on("disconnect", () => {
    socket.user.online = false; saveDB();
    io.emit("presence:update", db.users.filter(u => !u.disabled).map(publicUser));
  });
});
app.use((err, _req, res, _next) => {
  const status = err instanceof multer.MulterError ? 400 : 400;
  res.status(status).json({ error: err.message || "Something went wrong." });
});
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

ensureAdmin().then(() => server.listen(PORT, () => console.log(`WobbleChat running at http://localhost:${PORT}`)));
