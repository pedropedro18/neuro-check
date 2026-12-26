import { Router } from "express";
import { pool } from "../config/database.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";

const router = Router();
router.use(verificarToken);
router.use(permitirRoles("admin", "professional"));

const HOJE = (col) =>
  `(${col} AT TIME ZONE 'Africa/Luanda')::date = (now() AT TIME ZONE 'Africa/Luanda')::date`;

const rota = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Erro na fila de espera" });
  }
};

// Ver a fila de hoje
router.get("/", rota(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT a.*, p.full_name FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     WHERE a.institution_id = $1 AND p.active = true
       AND a.status IN ('em_espera','em_atendimento')
       AND ${HOJE("a.chegada_em")}
     ORDER BY (a.status = 'em_atendimento') DESC, a.urgente DESC, a.chegada_em`,
    [req.user.institutionId]
  );
  res.json(rows);
}));

// Check-in: o paciente chegou
router.post("/:id/chegada", rota(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE appointments
     SET status = 'em_espera', chegada_em = now(), urgente = $3
     WHERE id = $1 AND institution_id = $2 AND status = 'agendada'
       AND ${HOJE("scheduled_at")}
     RETURNING *`,
    [req.params.id, req.user.institutionId, req.body?.urgente === true]
  );
  if (!rows[0])
    return res.status(404).json({ error: "Não há consulta agendada para hoje com esse número" });
  res.json(rows[0]);
}));

// Médico chama o próximo
router.post("/proximo", rota(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE appointments SET status = 'em_atendimento'
     WHERE id = (
       SELECT a.id FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE a.institution_id = $1 AND p.active = true
         AND a.status = 'em_espera' AND ${HOJE("a.chegada_em")}
       ORDER BY a.urgente DESC, a.chegada_em
       LIMIT 1
       FOR UPDATE OF a SKIP LOCKED
     )
     RETURNING *`,
    [req.user.institutionId]
  );
  if (!rows[0]) return res.status(404).json({ error: "Fila vazia" });
  res.json(rows[0]);
}));

export default router;