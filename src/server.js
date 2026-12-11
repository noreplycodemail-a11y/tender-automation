import http from "node:http";
import { Server } from "socket.io";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { setIO } from "./services/socket.js";
import { seedAdmin } from "./controllers/auth.controller.js";
import { automation } from "./services/automation.service.js";
import { getSettings } from "./services/settings.service.js";
import * as browser from "./services/browser.service.js";

async function main() {
  await connectDB();
  await seedAdmin();
  await getSettings(); // defaults create + cache
  await automation.init();

  const { app, sessionMiddleware } = createApp();
  const server = http.createServer(app);

  // Socket.IO sirf logged-in admin ke liye
  const io = new Server(server);
  io.engine.use(sessionMiddleware);
  io.use((socket, next) => (socket.request.session?.adminId ? next() : next(new Error("unauthorized"))));
  setIO(io);

  // server.listen(env.port, env.host, () => {
  server.listen(env.port, () => {
    console.log(`\n  Tender Automation panel: http://${env.host}:${env.port}\n`);
    // console.log(`\n  Tender Automation panel: ${env.port}\n`);
  });

  const shutdown = async () => {
    console.log("\nShutting down...");
    await automation.stop().catch(() => {});
    await browser.close().catch(() => {});
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((e) => {
  console.error("Startup failed:", e.message);
  process.exit(1);
});
