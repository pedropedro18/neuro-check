import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import appoinmentsRoutes from "./routes/appointments.routes.js";
import { pool } from "./config/database.js";
import authRoutes from "./routes/auth.routes.js";
import patientRoutes from "./routes/patients.routes.js";
import { verificarToken, permitirRoles } from "./middleware/auth.js";
import headachesRoutes from "./routes/headaches.routes.js";
import queueRoutes from "./routes/queue.routes.js";
import usersRoutes from "./routes/users.routes.js";

const app = express();
app.set("trust proxy", 1);

app.use(helmet());

const origensPermitidas = [
  "https://neuro-check-mu.vercel.app",
  "http://localhost:5173",
  ...(process.env.FRONTEND_URL || "").split(",")
]
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // pedidos sem origin (Postman, health checks) são permitidos
      if (!origin || origensPermitidas.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
    optionsSuccessStatus: 204
  })
);

app.use(express.json({ limit: "20kb" }));

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false
  })
);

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
app.use("/api/appointments", appoinmentsRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/consultas", appoinmentsRoutes);
app.use("/api/headaches", headachesRoutes);
app.use("/api/fila", queueRoutes);
app.use("/api/users", usersRoutes);
app.use((req, res) => {
  res.status(404).json({
    erro: "Rota não encontrada."
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`NeuroCheck AI ativo em http://localhost:${PORT}`);
});