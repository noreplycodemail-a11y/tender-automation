import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import session from "express-session";
import MongoStore from "connect-mongo";
import helmet from "helmet";
import expressLayouts from "express-ejs-layouts";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { flash } from "./middleware/auth.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "views"));
  app.use(expressLayouts);
  app.set("layout", "layout");

  app.use(
    helmet({
      // inline scripts (EJS pages) + socket.io ke liye simple CSP
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'", "ws:", "wss:"],
          upgradeInsecureRequests: null, // http://localhost par https force na ho
        },
      },
    })
  );
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "public")));

  const sessionMiddleware = session({
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: env.mongoUri, collectionName: "sessions" }),
    cookie: { httpOnly: true, sameSite: "lax", secure: false, maxAge: 1000 * 60 * 60 * 12 },
  });
  app.use(sessionMiddleware);
  app.use(flash);

  app.use(routes);
  app.use(notFound);
  app.use(errorHandler);

  return { app, sessionMiddleware };
}
