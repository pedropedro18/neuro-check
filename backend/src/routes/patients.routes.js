import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/database.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";

const router = Router();

router.use(verificarToken);
router.use(permitirRoles("admin", "professional"));

const GENEROS = ["masculino", "feminino", "outro", "não informado"];

const patientSchema = z.object({
  patient_code: z.string().min(1).max(50),
  full_name: z.string().min(3).max(150),
  birth_date: z.string().date().optional().or(z.literal("")),
  gender: z.enum(GENEROS).optional()
});

const noteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(10000).optional()
});

async function registarAuditoria(req, action, resourceId) {
  await pool.query(
    `INSERT INTO audit_logs (
      institution_id, user_id, action, resource, resource_id
    )
    VALUES ($1, $2, $3, $4, $5)`,
    [req.user.institutionId, req.user.userId, action, "PATIENT", resourceId]
  );
}

function dataNoFuturo(data) {
  return data && data > new Date().toISOString().slice(0, 10);
}

// Trata os erros das rotas assíncronas
const seguro = (fn) => async (req, res, next) => {
  try {
    await fn(req, res, next);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        erro: "Este código de paciente já existe.",
        error: "Este código de paciente já existe."
      });
    }
    if (error.code === "22P02") {
      return res.status(400).json({ erro: "ID inválido.", error: "ID inválido." });
    }
    console.error("Erro:", error.code, error.message);
    res.status(500).json({ erro: "Erro no pedido.", error: "Erro no pedido." });
  }
};

// Confirma que o paciente existe, está ativo e é da instituição
const carregarPaciente = seguro(async (req, res, next) => {
  const { rows } = await pool.query(
    `SELECT * FROM patients
     WHERE id = $1 AND institution_id = $2 AND active = true`,
    [req.params.id, req.user.institutionId]
  );
  if (!rows[0]) {
    return res.status(404).json({ error: "Paciente não encontrado." });
  }
  req.patient = rows[0];
  next();
});

// Registar paciente
router.post("/", seguro(async (req, res) => {
  const validation = patientSchema.safeParse(req.body);
  if (!validation.success) {
    return res.status(400).json({ erro: "Dados do paciente inválidos." });
  }

  const { patient_code, full_name, birth_date, gender } = validation.data;
  if (dataNoFuturo(birth_date)) {
    return res.status(400).json({
      erro: "A data de nascimento não pode ser no futuro."
    });
  }

  const { rows } = await pool.query(
    `INSERT INTO patients (
      institution_id, patient_code, full_name,
      birth_date, gender, created_by
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, patient_code, full_name, created_at`,
    [
      req.user.institutionId,
      patient_code,
      full_name,
      birth_date || null,
      gender || "não informado",
      req.user.userId
    ]
  );

  await registarAuditoria(req, "CREATE", rows[0].id);
  res.status(201).json({ mensagem: "Paciente registado.", paciente: rows[0] });
}));

// Consultar pacientes ativos da instituição
router.get("/", seguro(async (req, res) => {
  const result = await pool.query(
    `SELECT id, patient_code, full_name, birth_date, gender, created_at
     FROM patients
     WHERE institution_id = $1 AND active = true
     ORDER BY created_at DESC
     LIMIT 100`,
    [req.user.institutionId]
  );
  res.json({ total: result.rowCount, pacientes: result.rows });
}));

// Editar paciente
router.put("/:id", seguro(async (req, res) => {
  const validation = patientSchema.safeParse(req.body);
  if (!validation.success) {
    return res.status(400).json({ erro: "Dados do paciente inválidos." });
  }

  const { patient_code, full_name, birth_date, gender } = validation.data;
  if (dataNoFuturo(birth_date)) {
    return res.status(400).json({
      erro: "A data de nascimento não pode ser no futuro."
    });
  }

  const { rows } = await pool.query(
    `UPDATE patients
     SET patient_code = $1, full_name = $2, birth_date = $3, gender = $4
     WHERE id = $5 AND institution_id = $6 AND active = true
     RETURNING id, patient_code, full_name`,
    [
      patient_code,
      full_name,
      birth_date || null,
      gender || "não informado",
      req.params.id,
      req.user.institutionId
    ]
  );
  if (!rows[0]) {
    return res.status(404).json({ erro: "Paciente não encontrado." });
  }

  await registarAuditoria(req, "UPDATE", rows[0].id);
  res.json({ mensagem: "Paciente atualizado.", paciente: rows[0] });
}));

// Remover paciente (marca como inativo)
router.delete("/:id", seguro(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE patients
     SET active = false
     WHERE id = $1 AND institution_id = $2 AND active = true
     RETURNING id`,
    [req.params.id, req.user.institutionId]
  );
  if (!rows[0]) {
    return res.status(404).json({ erro: "Paciente não encontrado." });
  }

  await registarAuditoria(req, "DELETE", rows[0].id);
  res.json({ mensagem: "Paciente removido." });
}));

// Detalhe do paciente
router.get("/:id", carregarPaciente, (req, res) => res.json(req.patient));

// Listar notas
router.get("/:id/notes", carregarPaciente, seguro(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM patient_notes
     WHERE patient_id = $1 AND institution_id = $2
     ORDER BY created_at DESC`,
    [req.patient.id, req.user.institutionId]
  );
  res.json(rows);
}));

// Criar nota
router.post("/:id/notes", carregarPaciente, seguro(async (req, res) => {
  const validation = noteSchema.safeParse(req.body);
  if (!validation.success) {
    return res.status(400).json({ error: "Nota inválida." });
  }

  const { title, content } = validation.data;
  const { rows } = await pool.query(
    `INSERT INTO patient_notes (patient_id, institution_id, title, content)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [req.patient.id, req.user.institutionId, title, content || ""]
  );
  res.status(201).json(rows[0]);
}));

// Apagar nota
router.delete("/:id/notes/:noteId", carregarPaciente, seguro(async (req, res) => {
  const result = await pool.query(
    `DELETE FROM patient_notes
     WHERE id = $1 AND patient_id = $2 AND institution_id = $3`,
    [req.params.noteId, req.patient.id, req.user.institutionId]
  );
  if (!result.rowCount) {
    return res.status(404).json({ error: "Nota não encontrada." });
  }
  res.json({ ok: true });
}));

export default router;