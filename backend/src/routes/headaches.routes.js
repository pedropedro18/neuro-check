import express from 'express';
// Use a mesma linha de importação da base que está no patients.routes.js
import { pool } from '../db.js';

const router = express.Router();

const CAMPOS = `id, patient_id AS "patientId",
  to_char(data, 'YYYY-MM-DD') AS data, intensidade,
  duracao_horas::float AS "duracaoHoras", localizacao, observacoes`;

function validar(h) {
  if (!h.patientId) return 'patientId é obrigatório';
  if (!h.data || Number.isNaN(Date.parse(h.data))) return 'data inválida';
  const i = Number(h.intensidade);
  if (!Number.isInteger(i) || i < 0 || i > 10) return 'intensidade deve ser um inteiro de 0 a 10';
  return null;
}

const valores = (h) => [
  h.patientId, h.data, h.intensidade,
  h.duracaoHoras || null, h.localizacao || null, h.observacoes || null,
];

const rota = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ erro: 'Erro no servidor' });
  });

const buscar = async (id) =>
  (await pool.query(`SELECT ${CAMPOS} FROM headaches WHERE id::text = $1`, [id])).rows[0];

const naoEncontrado = (res) => res.status(404).json({ erro: 'Registro não encontrado' });

router.get('/', rota(async (req, res) => {
  const { patientId } = req.query;
  const { rows } = await pool.query(
    `SELECT ${CAMPOS} FROM headaches
     WHERE $1::text IS NULL OR patient_id = $1 ORDER BY data`,
    [patientId || null]
  );
  res.json(rows);
}));

router.get('/:id', rota(async (req, res) => {
  const item = await buscar(req.params.id);
  item ? res.json(item) : naoEncontrado(res);
}));

router.post('/', rota(async (req, res) => {
  const dados = req.body || {};
  const erro = validar(dados);
  if (erro) return res.status(400).json({ erro });

  const { rows } = await pool.query(
    `INSERT INTO headaches
     (patient_id, data, intensidade, duracao_horas, localizacao, observacoes)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${CAMPOS}`,
    valores(dados)
  );
  res.status(201).json(rows[0]);
}));

router.put('/:id', rota(async (req, res) => {
  const atual = await buscar(req.params.id);
  if (!atual) return naoEncontrado(res);

  const novo = { ...atual, ...req.body };
  const erro = validar(novo);
  if (erro) return res.status(400).json({ erro });

  const { rows } = await pool.query(
    `UPDATE headaches SET patient_id=$1, data=$2, intensidade=$3,
     duracao_horas=$4, localizacao=$5, observacoes=$6
     WHERE id=$7 RETURNING ${CAMPOS}`,
    [...valores(novo), atual.id]
  );
  res.json(rows[0]);
}));

router.delete('/:id', rota(async (req, res) => {
  const { rowCount } = await pool.query(
    'DELETE FROM headaches WHERE id::text = $1', [req.params.id]
  );
  rowCount ? res.status(204).end() : naoEncontrado(res);
}));

export default router;