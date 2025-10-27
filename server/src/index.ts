import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";

const app = express();
app.use(cors());
app.get("/", (_req, res) => res.send("OK"));

const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: "*" } });

io.on("connection", (socket) => {
  const room = "lobby";
  socket.join(room);

  socket.on("state", (data) =>
    socket.to(room).emit("state", { id: socket.id, ...data })
  );
  socket.on("chat", (msg) =>
    io.to(room).emit("chat", { id: socket.id, msg, ts: Date.now() })
  ); // ✅
  socket.on("disconnect", () => io.to(room).emit("leave", { id: socket.id }));
});

const PORT = 3001;
httpServer.listen(PORT, "0.0.0.0", () =>
  console.log(`🚀 Server on http://localhost:${PORT}`)
);
