import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/database.js";
import {
  verificarToken,
  permitirRoles
} from "../middleware/auth.js";

const router = Router();

router.use(verificarToken);
router.use(permitirRoles("admin", "professional"));

const GENEROS = ["masculino", "feminino", "outro", "não informado"];

const patientSchema = z.object({
  patient_code: z.string().min(2).max(50),
  full_name: z.string().min(3).max(150),
  birth_date: z.string().date().optional().or(z.literal("")),
  gender: z.enum(GENEROS).optional()
});

async function registarAuditoria(req, action, resourceId) {
  await pool.query(
    `INSERT INTO audit_logs (
      institution_id,
      user_id,
      action,
      resource,
      resource_id
    )
    VALUES ($1, $2, $3, $4, $5)`,
    [
      req.user.institutionId,
      req.user.userId,
      action,
      "PATIENT",
      resourceId
    ]
  );
}

function dataNoFuturo(data) {
  return data && data > new Date().toISOString().slice(0, 10);
}

// Registar paciente
router.post("/", async (req, res) => {
  const validation = patientSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      erro: "Dados do paciente inválidos."
    });
  }

  const { patient_code, full_name, birth_date, gender } = validation.data;

  if (dataNoFuturo(birth_date)) {
    return res.status(400).json({
      erro: "A data de nascimento não pode ser no futuro."
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO patients (
        institution_id,
        patient_code,
        full_name,
        birth_date,
        gender,
        created_by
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

    const patient = result.rows[0];

    await registarAuditoria(req, "CREATE", patient.id);

    res.status(201).json({
      mensagem: "Paciente registado.",
      paciente: patient
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        erro: "Este código de paciente já existe."
      });
    }

    console.error("Erro ao registar paciente:", error.code, error.message);

    res.status(500).json({
      erro: "Erro ao registar paciente."
    });
  }
});

// Consultar pacientes ativos da instituição
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, patient_code, full_name,
              birth_date, gender, created_at
       FROM patients
       WHERE institution_id = $1 AND active = true
       ORDER BY created_at DESC
       LIMIT 100`,
      [req.user.institutionId]
    );

    res.json({
      total: result.rowCount,
      pacientes: result.rows
    });

  } catch (error) {
    console.error("Erro ao consultar pacientes:", error.code, error.message);

    res.status(500).json({
      erro: "Erro ao consultar pacientes."
    });
  }
});

// Editar paciente
router.put("/:id", async (req, res) => {
  const validation = patientSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      erro: "Dados do paciente inválidos."
    });
  }

  const { patient_code, full_name, birth_date, gender } = validation.data;

  if (dataNoFuturo(birth_date)) {
    return res.status(400).json({
      erro: "A data de nascimento não pode ser no futuro."
    });
  }

  try {
    const result = await pool.query(
      `UPDATE patients
       SET patient_code = $1,
           full_name = $2,
           birth_date = $3,
           gender = $4
       WHERE id = $5
         AND institution_id = $6
         AND active = true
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

    if (result.rowCount === 0) {
      return res.status(404).json({
        erro: "Paciente não encontrado."
      });
    }

    await registarAuditoria(req, "UPDATE", result.rows[0].id);

    res.json({
      mensagem: "Paciente atualizado.",
      paciente: result.rows[0]
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        erro: "Este código de paciente já existe."
      });
    }

    if (error.code === "22P02") {
      return res.status(400).json({
        erro: "ID inválido."
      });
    }

    console.error("Erro ao atualizar paciente:", error.code, error.message);

    res.status(500).json({
      erro: "Erro ao atualizar paciente."
    });
  }
});

// Remover paciente (marca como inativo)
router.delete("/:id", async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE patients
       SET active = false
       WHERE id = $1
         AND institution_id = $2
         AND active = true
       RETURNING id`,
      [req.params.id, req.user.institutionId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        erro: "Paciente não encontrado."
      });
    }

    await registarAuditoria(req, "DELETE", result.rows[0].id);

    res.json({ mensagem: "Paciente removido." });

  } catch (error) {
    if (error.code === "22P02") {
      return res.status(400).json({
        erro: "ID inválido."
      });
    }

    console.error("Erro ao remover paciente:", error.code, error.message);

    res.status(500).json({
      erro: "Erro ao remover paciente."
    });
  }
});
// Detalhe do paciente
router.get("/:id", async (req, res) => {
  console.log("user:", req.user, "param:", req.params.id);
  const { rows } = await pool.query(
    "SELECT * FROM patients WHERE id=$1 AND institution_id=$2",
    [req.params.id, req.user.institution_id]
  );
  if (!rows[0]) return res.status(404).json({ error: "Paciente não encontrado" });
  res.json(rows[0]);
});

// Listar notas
router.get("/:id/notes", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM patient_notes
     WHERE patient_id=$1 AND institution_id=$2
     ORDER BY created_at DESC`,
    [req.params.id, req.user.institution_id]
  );
  res.json(rows);
});

// Criar nota
router.post("/:id/notes", async (req, res) => {
  const { title, content } = req.body;
  if (!title) return res.status(400).json({ error: "Título obrigatório" });
  const { rows } = await pool.query(
    `INSERT INTO patient_notes (patient_id, institution_id, title, content)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.params.id, req.user.institution_id, title, content || ""]
  );
  res.status(201).json(rows[0]);
});

// Apagar nota
router.delete("/:id/notes/:noteId", async (req, res) => {
  await pool.query(
    "DELETE FROM patient_notes WHERE id=$1 AND patient_id=$2 AND institution_id=$3",
    [req.params.noteId, req.params.id, req.user.institution_id]
  );
  res.json({ ok: true });
});
export default router;