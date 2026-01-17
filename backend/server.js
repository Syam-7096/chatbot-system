// server.js
const express = require("express");
const http = require("http");
const session = require("express-session");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const crypto = require("crypto");
const path = require("path");
const MongoStore = require("connect-mongo").default;

require("dotenv").config({
  path: path.join(__dirname, "../.env"),
});

const app = express();
const server = http.createServer(app);

const MONGO_URI = process.env.MONGO_URI;
const PORT = process.env.PORT || 3000;

// ---------------------------
// Basic middlewares
// ---------------------------
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// ---------------------------
// MongoDB connection + session store
// ---------------------------
async function connectDBAndStart() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("✅ MongoDB connected");

    const sessionMiddleware = session({
      secret: process.env.SESSION_SECRET || "supersecretkey123",
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({
        mongoUrl: MONGO_URI,
        collectionName: "express_sessions",
      }),
      cookie: {
        httpOnly: true,
        secure: false,
      },
    });


    app.use(sessionMiddleware);
    setupRoutesAfterSession();

    const io = new Server(server);

    const wrap = (middleware) => (socket, next) =>
      middleware(socket.request, {}, next);

    io.use(wrap(sessionMiddleware));

    io.use((socket, next) => {
      const session = socket.request.session;
      if (!session) return next();
      next();
    });

    setupSocketIO(io);

    server.listen(PORT, () =>
      console.log(`🚀 Server running at http://localhost:${PORT}`)
    );
  } catch (err) {
    console.error("❌ MongoDB connection failed:", err);
    process.exit(1);
  }
}

connectDBAndStart();

// ---------------------------
// MongoDB Schemas
// ---------------------------
const SessionSchema = new mongoose.Schema({
  sessionId: String,
  name: String,
  lastSeen: Date,
});

const MessageSchema = new mongoose.Schema({
  sessionId: String,
  sender: String,
  message: String,
  ts: Date,
});

const SessionModel = mongoose.model("Session", SessionSchema);
const Message = mongoose.model("Message", MessageSchema);

const OWNER_ROOM = "owners";

function genId() {
  return crypto.randomBytes(4).toString("hex");
}

// ---------------------------
// Routes
// ---------------------------
function setupRoutesAfterSession() {
  app.use(express.static(path.join(__dirname, "../frontend/public")));

  app.get("/", (req, res) =>
    res.sendFile(path.join(__dirname, "../frontend/public/index.html"))
  );

  app.get("/owner", (req, res) => {
    if (!req.session.authenticated) return res.redirect("/login");
    res.sendFile(path.join(__dirname, "../frontend/public/owner.html"));
  });

  app.get("/login", (req, res) =>
    res.sendFile(path.join(__dirname, "../frontend/public/login.html"))
  );

  app.post("/login", (req, res) => {
    const { username, password } = req.body;
    if (username === process.env.OWNER_USER && password === process.env.OWNER_PASS) {
      req.session.authenticated = true;
      return res.redirect("/owner");
    }
    res.redirect("/login");
  });
  
  app.get("/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        console.error("Logout error:", err);
      }
      res.redirect("/login");
    });
  });

  // API to get messages for a session
 app.get("/api/messages/:sessionId", async (req, res) => {
    const messages = await Message.find({ sessionId: req.params.sessionId })
      .sort({ ts: 1 });

    res.json(messages.map(m => ({
      sender: m.sender,
      message: m.message,
      ts: m.ts
    })));
  });


  // API to get all sessions
  app.get("/api/sessions", async (req, res) => {
    try {
      const sessions = await SessionModel.find({
        sessionId: { $exists: true, $ne: "" }
      })
      .sort({ lastSeen: -1 })
      .exec();

      res.json(sessions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });
}

async function getOnlineSessions() {
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  return SessionModel.find({ lastSeen: { $gte: fiveMinutesAgo } });
}

// ---------------------------
// Socket.IO
// ---------------------------
function setupSocketIO(io) {
  io.on("connection", (socket) => {
    const reqSession = socket.request.session;

    socket.on("init", async (data) => {
      let chatSession =
        data?.sessionId &&
        (await SessionModel.findOne({ sessionId: data.sessionId }));

      if (!chatSession) {
        chatSession = await SessionModel.create({
          sessionId: genId(),
          name: "Visitor",
          lastSeen: new Date(),
        });
      } else {
        chatSession.lastSeen = new Date();
        await chatSession.save();
      }

      socket.join(chatSession.sessionId);
      socket.emit("session", { 
        sessionId: chatSession.sessionId,
        name: chatSession.name 
      });

      // Update owner dashboard
      const onlineUsers = await getOnlineSessions();
      io.to(OWNER_ROOM).emit("userList", onlineUsers);

      // Send existing messages to user
      const existingMessages = await Message.find({ 
        sessionId: chatSession.sessionId 
      }).sort({ ts: 1 }).exec();
      socket.emit("existingMessages", existingMessages);
    });

    socket.on("ownerJoin", async () => {
      if (!socket.request.session?.authenticated) {
        console.log("Unauthorized owner join attempt");
        return;
      }
      
      socket.join(OWNER_ROOM);
      const onlineUsers = await getOnlineSessions();
      socket.emit("userList", onlineUsers);
    });

    socket.on("chatMessage", async ({ sessionId, message }) => {
      // Save message to DB
      const newMessage = await Message.create({
        sessionId,
        sender: "User",
        message,
        ts: new Date(),
      });

      // Update session lastSeen
      await SessionModel.findOneAndUpdate(
        { sessionId },
        { lastSeen: new Date() }
      );

      // Send to owner room (all owners)
      io.to(OWNER_ROOM).emit("chatMessage", newMessage);
    });
    socket.on("ownerMessage", async ({ sessionId, message }) => {
      // Save message to DB
      const newMessage = await Message.create({
        sessionId,
        sender: "Owner",
        message,
        ts: new Date(),
      });

      // Send to user (visitor)
      io.to(sessionId).emit("chatMessage", newMessage);

      // Send to all owners EXCEPT the sender
      socket.to(OWNER_ROOM).emit("chatMessage", newMessage);
    });
  });
}