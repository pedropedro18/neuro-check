import { Router } from "express";
import pg from "pg";
import { z } from "zod";
import { pool } from "../config/database.js";
import { verificarToken, permitirRoles } from "../middleware/auth.js";

// Colunas DATE chegam como "AAAA-MM-DD"
pg.types.setTypeParser(1082, (v) => v);

const router = Router();

router.use(verificarToken);
router.use(permitirRoles("admin", "professional"));

const GENEROS = ["masculino", "feminino", "outro", "não informado"];

const patientSchema = z.object({
  patient_code: z.string().trim().min(1).max(50),
  full_name: z.string().trim().min(3).max(150),
  birth_date: z.string().date().nullish().or(z.literal("")),
  gender: z.enum(GENEROS).nullish(),
  phone: z.string().trim().nullish()
    .refine((v) => !v || /^\+?[\d\s()-]+$/.test(v))
    .transform((v) => {
      if (v === undefined) return undefined; // não enviado
      const d = (v || "").replace(/\D/g, "");
      return d.length === 9 ? "244" + d : d;
    })
    .refine((d) => !d || (d.length >= 10 && d.length <= 15))
});

const noteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(10000).optional()
});

const falha = (res, status, msg) =>
  res.status(status).json({ erro: msg, error: msg });

const comContacto = (p) => ({ ...p, contacto: p.phone });

const dataNoFuturo = (data) =>
  data && data > new Date().toISOString().slice(0, 10);

async function transacao(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const resultado = await fn(client);
    await client.query("COMMIT");
    return resultado;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function registarAuditoria(db, req, action, resourceId, resource = "PATIENT") {
  await db.query(
    `INSERT INTO audit_logs (institution_id, user_id, action, resource, resource_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [req.user.institutionId, req.user.userId, action, resource, resourceId]
  );
}

// Trata os erros das rotas assíncronas
const seguro = (fn) => async (req, res, next) => {
  try {
    await fn(req, res, next);
  } catch (error) {
    if (error.code === "23505") {
      return falha(res, 409, "Este código de paciente já existe.");
    }
    if (error.code === "22P02") return falha(res, 400, "ID inválido.");
    console.error("Erro:", error.code, error.message);
    falha(res, 500, "Erro no pedido.");
  }
};

// Confirma que o paciente existe, está ativo e é da instituição
const carregarPaciente = seguro(async (req, res, next) => {
  const { rows } = await pool.query(
    `SELECT * FROM patients
     WHERE id = $1 AND institution_id = $2 AND active = true`,
    [req.params.id, req.user.institutionId]
  );
  if (!rows[0]) return falha(res, 404, "Paciente não encontrado.");
  req.patient = rows[0];
  next();
});

// Registar paciente
router.post("/", seguro(async (req, res) => {
  const validation = patientSchema.safeParse(req.body);
  if (!validation.success) return falha(res, 400, "Dados do paciente inválidos.");

  const { patient_code, full_name, birth_date, gender, phone } = validation.data;
  if (dataNoFuturo(birth_date)) {
    return falha(res, 400, "A data de nascimento não pode ser no futuro.");
  }

  const paciente = await transacao(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO patients (
         institution_id, patient_code, full_name,
         birth_date, gender, created_by, phone
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, patient_code, full_name, phone, created_at`,
      [
        req.user.institutionId, patient_code, full_name,
        birth_date || null, gender || "não informado",
        req.user.userId, phone || null
      ]
    );
    await registarAuditoria(db, req, "CREATE", rows[0].id);
    return rows[0];
  });

  res.status(201).json({
    mensagem: "Paciente registado.",
    paciente: comContacto(paciente)
  });
}));

// Consultar pacientes ativos da instituição
router.get("/", seguro(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, patient_code, full_name, birth_date, gender,
            phone, phone AS contacto, created_at
     FROM patients
     WHERE institution_id = $1 AND active = true
     ORDER BY created_at DESC
     LIMIT 100`,
    [req.user.institutionId]
  );
  res.json({ total: rows.length, pacientes: rows });
}));

// Editar paciente (campos não enviados mantêm o valor atual)
router.put("/:id", carregarPaciente, seguro(async (req, res) => {
  const validation = patientSchema.safeParse(req.body);
  if (!validation.success) return falha(res, 400, "Dados do paciente inválidos.");

  const { patient_code, full_name, birth_date, gender, phone } = validation.data;
  if (dataNoFuturo(birth_date)) {
    return falha(res, 400, "A data de nascimento não pode ser no futuro.");
  }

  const atual = req.patient;
  const paciente = await transacao(async (db) => {
    const { rows } = await db.query(
      `UPDATE patients
       SET patient_code = $1, full_name = $2, birth_date = $3,
           gender = $4, phone = $5
       WHERE id = $6 AND institution_id = $7 AND active = true
       RETURNING id, patient_code, full_name, phone`,
      [
        patient_code, full_name,
        birth_date === undefined ? atual.birth_date : birth_date || null,
        gender || atual.gender || "não informado",
        phone === undefined ? atual.phone : phone || null,
        atual.id, req.user.institutionId
      ]
    );
    if (rows[0]) await registarAuditoria(db, req, "UPDATE", rows[0].id);
    return rows[0];
  });

  if (!paciente) return falha(res, 404, "Paciente não encontrado.");
  res.json({ mensagem: "Paciente atualizado.", paciente: comContacto(paciente) });
}));

// Remover paciente (marca como inativo)
router.delete("/:id", seguro(async (req, res) => {
  const removido = await transacao(async (db) => {
    const { rows } = await db.query(
      `UPDATE patients SET active = false
       WHERE id = $1 AND institution_id = $2 AND active = true
       RETURNING id`,
      [req.params.id, req.user.institutionId]
    );
    if (rows[0]) await registarAuditoria(db, req, "DELETE", rows[0].id);
    return rows[0];
  });

  if (!removido) return falha(res, 404, "Paciente não encontrado.");
  res.json({ mensagem: "Paciente removido." });
}));

// Detalhe do paciente
router.get("/:id", carregarPaciente, seguro(async (req, res) => {
  await registarAuditoria(pool, req, "READ", req.patient.id);
  res.json(comContacto(req.patient));
}));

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
  if (!validation.success) return falha(res, 400, "Nota inválida.");

  const { title, content } = validation.data;
  const nota = await transacao(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO patient_notes (patient_id, institution_id, title, content)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.patient.id, req.user.institutionId, title, content || ""]
    );
    await registarAuditoria(db, req, "CREATE", rows[0].id, "PATIENT_NOTE");
    return rows[0];
  });
  res.status(201).json(nota);
}));

// Apagar nota
router.delete("/:id/notes/:noteId", carregarPaciente, seguro(async (req, res) => {
  const apagada = await transacao(async (db) => {
    const { rows } = await db.query(
      `DELETE FROM patient_notes
       WHERE id = $1 AND patient_id = $2 AND institution_id = $3
       RETURNING id`,
      [req.params.noteId, req.patient.id, req.user.institutionId]
    );
    if (rows[0]) {
      await registarAuditoria(db, req, "DELETE", rows[0].id, "PATIENT_NOTE");
    }
    return rows[0];
  });

  if (!apagada) return falha(res, 404, "Nota não encontrada.");
  res.json({ ok: true });
}));

export default router;