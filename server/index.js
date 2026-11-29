require("dotenv").config();
const path = require("path");
const express = require("express");
const { createServer } = require("http");
const { Server } = require("socket.io");
const registerSocketHandlers = require("./socketHandlers");

const PORT = process.env.PORT || 3002;
const isProduction = process.env.NODE_ENV === "production";

const app = express();
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: isProduction ? false : { origin: "http://localhost:5174", credentials: true },
});

registerSocketHandlers(io);

if (isProduction) {
  const clientDist = path.join(__dirname, "../client/dist");
  app.use(express.static(clientDist));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

httpServer.listen(PORT, () => {
  console.log(`Numble server running on port ${PORT}`);
});
