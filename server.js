const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });

// rooms: { roomCode: Set of ws clients }
const rooms = {};

wss.on("connection", (ws) => {
  ws.room = null;
  ws.nickname = "Anon";

  ws.on("message", (data) => {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }

    // JOIN a room
    if (msg.type === "join") {
      const code = msg.room?.trim().toLowerCase();
      const nick = msg.nickname?.trim().slice(0, 20) || "Anon";
      if (!code) return;

      ws.room = code;
      ws.nickname = nick;

      if (!rooms[code]) rooms[code] = new Set();
      rooms[code].add(ws);

      // Notify others in room
      broadcast(code, ws, {
        type: "system",
        text: `${nick} joined the room.`,
      });

      ws.send(JSON.stringify({ type: "system", text: `Joined room: ${code}` }));
      return;
    }

    // CHAT message (already encrypted by client)
    if (msg.type === "chat" && ws.room) {
      broadcast(ws.room, ws, {
        type: "chat",
        from: ws.nickname,
        ciphertext: msg.ciphertext, // server never sees plaintext
        ts: Date.now(),
      });
    }
  });

  ws.on("close", () => {
    if (ws.room && rooms[ws.room]) {
      rooms[ws.room].delete(ws);
      broadcast(ws.room, ws, {
        type: "system",
        text: `${ws.nickname} left the room.`,
      });
      if (rooms[ws.room].size === 0) delete rooms[ws.room];
    }
  });
});

function broadcast(room, sender, payload) {
  if (!rooms[room]) return;
  const json = JSON.stringify(payload);
  for (const client of rooms[room]) {
    if (client !== sender && client.readyState === WebSocket.OPEN) {
      client.send(json);
    }
  }
}

console.log(`CipherChat server running on port ${PORT}`);
