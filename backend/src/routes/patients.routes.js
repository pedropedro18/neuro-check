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

// Registar paciente
router.post("/", async (req, res) => {
  const schema = z.object({
    patient_code: z.string().min(2).max(50),
    full_name: z.string().min(3).max(150),
    birth_date: z.string().date().optional().or(z.literal("")),
    gender: z.enum([
      "masculino",
      "feminino",
      "outro",
      "não informado"
    ]).optional()
  });

  const validation = schema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      erro: "Dados do paciente inválidos."
    });
  }

  const {
    patient_code,
    full_name,
    birth_date,
    gender
  } = validation.data;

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
        "CREATE",
        "PATIENT",
        patient.id
      ]
    );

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

// Consultar pacientes da instituição
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, patient_code, full_name,
              birth_date, gender, created_at
       FROM patients
       WHERE institution_id = $1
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

export default router;