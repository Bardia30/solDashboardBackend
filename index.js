import "dotenv/config";
import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server as SocketServer } from "socket.io";
import { db, initDB } from "./store.js";
import { ClerkExpressWithAuth } from "@clerk/express";

const PORT = process.env.PORT || 4000;
const ORIGIN = process.env.CORS_ORIGIN || "http://localhost:3000"; // your Vite dev
const app = express();
const httpServer = createServer(app);
const io = new SocketServer(httpServer, {
  cors: { origin: ORIGIN, methods: ["GET", "POST", "PUT", "PATCH", "DELETE"] }
});

await initDB();

app.use(cors({ origin: ORIGIN, credentials: true }));
app.use(express.json());

// --- Optional Clerk protection (comment out to disable) ---
const requireAuth = ClerkExpressWithAuth({
  // by default, makes req.auth available. We'll do a soft guard below.
});

// Allow reads for everyone; require auth for writes (toggle as you like)
const ensureWriteAccess = (req, res, next) => {
  // If you want to enforce Clerk:
  // if (!req.auth?.userId) return res.status(401).json({ error: "Unauthorized" });
  next();
};

// ---------- Helpers ----------
const broadcast = (event, payload) => io.emit(event, payload);
const write = async () => db.write();

// ---------- Routes ----------
app.get("/health", (_, res) => res.json({ ok: true }));

// teachers
app.get("/teachers", async (_, res) => {
  await db.read(); res.json(db.data.teachers);
});
app.post("/teachers", ensureWriteAccess, async (req, res) => {
  const t = req.body;
  db.data.teachers.push(t);
  await write();
  broadcast("teachers:update", db.data.teachers);
  res.status(201).json(t);
});

// students
app.get("/students", async (_, res) => {
  await db.read(); res.json(db.data.students);
});
app.post("/students", ensureWriteAccess, async (req, res) => {
  const s = req.body;
  db.data.students.push(s);
  await write();
  broadcast("students:update", db.data.students);
  res.status(201).json(s);
});
app.put("/students/:id", ensureWriteAccess, async (req, res) => {
  const { id } = req.params;
  const idx = db.data.students.findIndex(s => s.id === id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  db.data.students[idx] = { ...db.data.students[idx], ...req.body };
  await write();
  broadcast("students:update", db.data.students);
  res.json(db.data.students[idx]);
});

// timeSlots
app.get("/timeSlots", async (_, res) => {
  await db.read(); res.json(db.data.timeSlots);
});
app.put("/timeSlots", ensureWriteAccess, async (req, res) => {
  db.data.timeSlots = req.body; // array of strings
  await write();
  broadcast("timeSlots:update", db.data.timeSlots);
  res.json(db.data.timeSlots);
});

// lessons
app.get("/lessons", async (req, res) => {
  await db.read();
  // optional filtering: ?date=YYYY-MM-DD&teacherId=t1
  const { date, teacherId } = req.query;
  let out = db.data.lessons;
  if (date) out = out.filter(l => l.date === date);
  if (teacherId) out = out.filter(l => l.teacherId === teacherId);
  res.json(out);
});
app.post("/lessons", ensureWriteAccess, async (req, res) => {
  const l = req.body;
  db.data.lessons.push(l);
  await write();
  broadcast("lessons:update", { type: "create", lesson: l });
  res.status(201).json(l);
});
app.put("/lessons/:id", ensureWriteAccess, async (req, res) => {
  const { id } = req.params;
  const idx = db.data.lessons.findIndex(l => l.id === id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  db.data.lessons[idx] = { ...db.data.lessons[idx], ...req.body };
  await write();
  broadcast("lessons:update", { type: "update", lesson: db.data.lessons[idx] });
  res.json(db.data.lessons[idx]);
});
app.delete("/lessons/:id", ensureWriteAccess, async (req, res) => {
  const { id } = req.params;
  const idx = db.data.lessons.findIndex(l => l.id === id);
  if (idx === -1) return res.status(404).json({ error: "Not found" });
  const [removed] = db.data.lessons.splice(idx, 1);
  await write();
  broadcast("lessons:update", { type: "delete", lesson: removed });
  res.json(removed);
});

// ---------- Socket.IO ----------
io.on("connection", (socket) => {
  console.log("client connected", socket.id);
  socket.on("disconnect", () => console.log("client disconnected", socket.id));
});

// ---------- Start ----------
httpServer.listen(PORT, () => {
  console.log(`API on http://localhost:${PORT}`);
});

