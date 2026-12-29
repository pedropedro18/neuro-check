import { Router } from "express";
import { pool } from "../config/database.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";

const router = Router();

router.use(verificarToken);
router.use(permitirRoles("admin", "professional"));

const CAMPOS = `h.id, h.patient_id AS "patientId",
  to_char(h.started_at AT TIME ZONE 'Africa/Luanda', 'YYYY-MM-DD') AS data,
  h.intensity AS intensidade,
  (EXTRACT(EPOCH FROM h.ended_at - h.started_at) / 3600)::float AS "duracaoHoras",
  h.location AS localizacao, h.notes AS observacoes`;

// Só registos de pacientes ativos desta instituição
const DA_INSTITUICAO = `EXISTS (SELECT 1 FROM patients p
  WHERE p.id::text = h.patient_id::text
  AND p.institution_id = $1 AND p.active = true)`;

// A data fica às 12h de Luanda; o fim é o início mais a duração
const INICIO = `(($2::date + time '12:00') AT TIME ZONE 'Africa/Luanda')`;
const FIM = `${INICIO} + $4::float8 * interval '1 hour'`;

const falha = (res, status, msg) =>
  res.status(status).json({ erro: msg, error: msg });

const seguro = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error("Erro:", err.code, err.message);
    falha(res, 500, "Erro no pedido.");
  });

async function validar(h, institutionId) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h.data)) return "Data inválida.";
  const i = Number(h.intensidade);
  if (!Number.isInteger(i) || i < 0 || i > 10) return "Intensidade deve ser de 0 a 10.";
  if (h.duracaoHoras && !(Number(h.duracaoHoras) >= 0)) return "Duração inválida.";
  const { rows } = await pool.query(
    `SELECT 1 FROM patients
     WHERE id::text = $1 AND institution_id = $2 AND active = true`,
    [String(h.patientId), institutionId]
  );
  return rows[0] ? null : "Paciente não encontrado.";
}

const valores = (h) => [
  h.patientId, h.data, h.intensidade,
  h.duracaoHoras || null, h.localizacao || null, h.observacoes || null,
];

const buscar = async (req) => (await pool.query(
  `SELECT ${CAMPOS} FROM headaches h
   WHERE ${DA_INSTITUICAO} AND h.id::text = $2`,
  [req.user.institutionId, req.params.id]
)).rows[0];

router.get("/", seguro(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${CAMPOS} FROM headaches h
     WHERE ${DA_INSTITUICAO}
     AND ($2::text IS NULL OR h.patient_id::text = $2)
     ORDER BY h.started_at`,
    [req.user.institutionId, req.query.patientId || null]
  );
  res.json(rows);
}));

router.get("/:id", seguro(async (req, res) => {
  const item = await buscar(req);
  item ? res.json(item) : falha(res, 404, "Registo não encontrado.");
}));

router.post("/", seguro(async (req, res) => {
  const dados = req.body || {};
  const erro = await validar(dados, req.user.institutionId);
  if (erro) return falha(res, 400, erro);

  const { rows } = await pool.query(
    `INSERT INTO headaches AS h
     (patient_id, started_at, intensity, ended_at, location, notes)
     VALUES ($1, ${INICIO}, $3, ${FIM}, $5, $6)
     RETURNING ${CAMPOS}`,
    valores(dados)
  );
  res.status(201).json(rows[0]);
}));

router.put("/:id", seguro(async (req, res) => {
  const atual = await buscar(req);
  if (!atual) return falha(res, 404, "Registo não encontrado.");

  const novo = { ...atual, ...req.body };
  const erro = await validar(novo, req.user.institutionId);
  if (erro) return falha(res, 400, erro);

  const { rows } = await pool.query(
    `UPDATE headaches AS h SET patient_id = $1, started_at = ${INICIO},
     intensity = $3, ended_at = ${FIM}, location = $5, notes = $6
     WHERE h.id = $7 RETURNING ${CAMPOS}`,
    [...valores(novo), atual.id]
  );
  res.json(rows[0]);
}));

router.delete("/:id", seguro(async (req, res) => {
  const atual = await buscar(req);
  if (!atual) return falha(res, 404, "Registo não encontrado.");
  await pool.query("DELETE FROM headaches WHERE id = $1", [atual.id]);
  res.status(204).end();
}));

export default router;