import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/database.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";

const router = Router();
router.use(verificarToken);
router.use(permitirRoles("admin", "professional"));

const schema = z.object({
  patient_id: z.coerce.number().int(),
  scheduled_at: z.string().datetime({ offset: true }),
  reason: z.string().max(300).optional(),
});

// Listar
router.get("/", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT a.*, p.full_name FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE a.institution_id = $1 AND p.active = true
         AND a.scheduled_at >= now() - interval '1 day'
       ORDER BY a.scheduled_at`,
      [req.user.institutionId]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Erro ao listar consultas" });
  }
});

// Marcar
router.post("/", async (req, res) => {
  const v = schema.safeParse(req.body);
  if (!v.success) return res.status(400).json({ error: "Dados inválidos" });
  const { patient_id, scheduled_at, reason } = v.data;
const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Luanda" });
  if (new Date(scheduled_at) < new Date(`${hoje}T00:00:00+01:00`))
    return res.status(400).json({ error: "A data já passou" });

  try {
    const p = await pool.query(
      "SELECT 1 FROM patients WHERE id=$1 AND institution_id=$2 AND active=true",
      [patient_id, req.user.institutionId]
    );
    if (!p.rows[0]) return res.status(404).json({ error: "Paciente não encontrado" });

    const clash = await pool.query(
      "SELECT 1 FROM appointments WHERE institution_id=$1 AND scheduled_at=$2 AND status='agendada'",
      [req.user.institutionId, scheduled_at]
    );
    if (clash.rows[0]) return res.status(409).json({ error: "Horário já ocupado" });

    const { rows } = await pool.query(
      `INSERT INTO appointments (patient_id, institution_id, scheduled_at, reason)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [patient_id, req.user.institutionId, scheduled_at, reason || ""]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Erro ao marcar consulta" });
  }
});

// Mudar estado (cancelar / realizada)
router.patch("/:id", async (req, res) => {
  const { status } = req.body;
  if (!["agendada", "realizada", "cancelada"].includes(status))
    return res.status(400).json({ error: "Estado inválido" });
  try {
    const { rows } = await pool.query(
      "UPDATE appointments SET status=$1 WHERE id=$2 AND institution_id=$3 RETURNING *",
      [status, req.params.id, req.user.institutionId]
    );
    if (!rows[0]) return res.status(404).json({ error: "Consulta não encontrada" });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Erro ao atualizar consulta" });
  }
});

export default router;