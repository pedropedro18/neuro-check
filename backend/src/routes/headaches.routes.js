const express = require('express');
const { randomUUID } = require('crypto');

const router = express.Router();

// Armazenamento temporário em memória (apagado ao reiniciar o servidor).
// Troque pelo seu banco de dados.
let headaches = [];

const CAMPOS = ['patientId', 'data', 'intensidade', 'duracaoHoras', 'localizacao', 'observacoes'];

const pegarCampos = (body = {}) =>
  Object.fromEntries(CAMPOS.filter((c) => body[c] !== undefined).map((c) => [c, body[c]]));

function validar(h) {
  if (!h.patientId) return 'patientId é obrigatório';
  if (!h.data || Number.isNaN(Date.parse(h.data))) return 'data inválida';
  const i = Number(h.intensidade);
  if (!Number.isInteger(i) || i < 0 || i > 10) return 'intensidade deve ser um inteiro de 0 a 10';
  return null;
}

// Listar (opcional: ?patientId=123)
router.get('/', (req, res) => {
  const { patientId } = req.query;
  res.json(patientId ? headaches.filter((h) => String(h.patientId) === patientId) : headaches);
});

// Buscar um
router.get('/:id', (req, res) => {
  const item = headaches.find((h) => h.id === req.params.id);
  if (!item) return res.status(404).json({ erro: 'Registro não encontrado' });
  res.json(item);
});

// Criar
router.post('/', (req, res) => {
  const dados = pegarCampos(req.body);
  const erro = validar(dados);
  if (erro) return res.status(400).json({ erro });

  const novo = { id: randomUUID(), ...dados };
  headaches.push(novo);
  res.status(201).json(novo);
});

// Atualizar
router.put('/:id', (req, res) => {
  const index = headaches.findIndex((h) => h.id === req.params.id);
  if (index === -1) return res.status(404).json({ erro: 'Registro não encontrado' });

  const atualizado = { ...headaches[index], ...pegarCampos(req.body) };
  const erro = validar(atualizado);
  if (erro) return res.status(400).json({ erro });

  headaches[index] = atualizado;
  res.json(atualizado);
});

// Remover
router.delete('/:id', (req, res) => {
  const total = headaches.length;
  headaches = headaches.filter((h) => h.id !== req.params.id);
  if (headaches.length === total) return res.status(404).json({ erro: 'Registro não encontrado' });
  res.status(204).end();
});

module.exports = router;