import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import { pool } from "./config/database.js";
import authRoutes from "./routes/auth.routes.js";
import patientRoutes from "./routes/patients.routes.js";

const app = express();
app.set("trust proxy", 1);

app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));

app.use(express.json({ limit: "20kb" }));

app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false
}));

app.get("/", (req, res) => {
  res.json({
    application: "NeuroCheck AI",
    version: "1.0.0",
    status: "online"
  });
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      server: "online",
      database: "connected"
    });
  } catch {
    res.status(503).json({
      server: "online",
      database: "unavailable"
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/patients", patientRoutes);

app.use((req, res) => {
  res.status(404).json({
    erro: "Rota não encontrada."
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`NeuroCheck AI ativo em http://localhost:${PORT}`);
});