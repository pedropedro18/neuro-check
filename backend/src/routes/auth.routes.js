import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { pool } from "../config/database.js";

const router = Router();

// Máximo de 10 tentativas falhadas por IP em 15 minutos
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: "Muitas tentativas. Aguarde 15 minutos." }
});

const bootstrapSchema = z.object({
  institution: z.object({
    name: z.string().min(3).max(200),
    institution_type: z.enum(["hospital", "clinic", "psychology_center"]),
    email: z.string().email()
  }),
  admin: z.object({
    full_name: z.string().min(3).max(150),
    email: z.string().email(),
    password: z.string().min(12).max(128)
  })
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128)
});

router.post("/bootstrap", limiteLogin, async (req, res) => {
  if (
    !process.env.BOOTSTRAP_KEY ||
    req.headers["x-bootstrap-key"] !== process.env.BOOTSTRAP_KEY
  ) {
    return res.status(403).json({
      erro: "Autorização de inicialização inválida."
    });
  }

  const validation = bootstrapSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      erro: "Dados inválidos.",
      detalhes: validation.error.flatten()
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const existing = await client.query("SELECT id FROM institutions LIMIT 1");

    if (existing.rowCount > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        erro: "A inicialização já foi realizada."
      });
    }

    const { institution, admin } = validation.data;
    const passwordHash = await bcrypt.hash(admin.password, 12);

    const institutionResult = await client.query(
      `INSERT INTO institutions (name, institution_type, email)
       VALUES ($1, $2, $3)
       RETURNING id, name`,
      [institution.name, institution.institution_type, institution.email]
    );

    const userResult = await client.query(
      `INSERT INTO users
       (institution_id, full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, 'admin')
       RETURNING id, full_name, email, role`,
      [
        institutionResult.rows[0].id,
        admin.full_name,
        admin.email.toLowerCase(),
        passwordHash
      ]
    );

    await client.query("COMMIT");

    res.status(201).json({
      mensagem: "Instituição inicializada com sucesso.",
      institution: institutionResult.rows[0],
      admin: userResult.rows[0]
    });

  } catch (error) {
    await client?.query("ROLLBACK").catch(() => {});
    console.error("Bootstrap:", error.message);
    res.status(500).json({
      erro: "Não foi possível inicializar a instituição."
    });

  } finally {
    client?.release();
  }
});

// Login
router.post("/login", limiteLogin, async (req, res) => {
  const validation = loginSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({ erro: "Dados de acesso inválidos." });
  }

  try {
    const { email, password } = validation.data;

    const result = await pool.query(
      `SELECT id, institution_id, full_name, email, password_hash, role
       FROM users
       WHERE email = $1 AND active = TRUE`,
      [email.toLowerCase()]
    );

    const user = result.rows[0];
    const passwordValid =
      user && (await bcrypt.compare(password, user.password_hash));

    if (!passwordValid) {
      return res.status(401).json({ erro: "Credenciais inválidas." });
    }

    const token = jwt.sign(
      {
        userId: user.id,
        institutionId: user.institution_id,
        role: user.role
      },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "8h", issuer: "neurocheck-ai" }
    );

    res.json({
      mensagem: "Autenticação realizada.",
      token,
      utilizador: {
        id: user.id,
        nome: user.full_name,
        email: user.email,
        role: user.role,
        institutionId: user.institution_id
      }
    });

  } catch (error) {
    console.error("Login:", error.message);
    res.status(500).json({ erro: "Erro interno de autenticação." });
  }
});

export default router;