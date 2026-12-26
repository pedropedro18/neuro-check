import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../config/database.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";

const router = Router();

const schema = z.object({
  full_name: z.string().trim().min(3).max(150),
  email: z.string().toLowerCase().pipe(z.$brand.email()),
  password: z.string().min(12).max(128),
});

router.post("/", verificarToken, permitirRoles("admin"), async (req, res) => {
  const v = schema.safeParse(req.body);
  if (!v.success)
    return res.status(400).json({ erro: "Verifique o nome, o email e a senha (mínimo 12)." });
  const { full_name, email, password } = v.data;
  try {
    const hash = await bcrypt.hash(password, 12);
    await pool.query(
      `INSERT INTO users (institution_id, full_name, email, password_hash, role, active)
       VALUES ($1, $2, $3, $4, 'professional', TRUE)`,
      [req.user.institutionId, full_name, email.toLowerCase(), hash]
    );
    res.status(201).json({ mensagem: "Médico criado." });
  } catch (e) {
    console.error(e);
    if (e.code === "23505") return res.status(409).json({ erro: "Email já registado." });
    res.status(500).json({ erro: "Erro ao criar médico." });
  }
});

export default router;