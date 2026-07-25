require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const Challenge = require('../models/Challenge');
const Session = require('../models/Session');

const router = express.Router();

const authenticate = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token requis' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch { res.status(401).json({ error: 'Token invalide' }); }
};

// Calculer le streak actuel d'un user
async function calcStreak(userId) {
  const sessions = await Session.find({ userId }).sort({ date: -1 });
  if (!sessions.length) return 0;
  const lastSession = new Date(sessions[0].date).getTime();
  return Math.floor((Date.now() - lastSession) / 86400000);
}

// Créer un challenge
router.post('/', authenticate, async (req, res) => {
  try {
    const { toUserId } = req.body;
    if (toUserId === req.userId) return res.status(400).json({ error: 'Pas contre toi-même !' });
    const existing = await Challenge.findOne({
      $or: [{ from: req.userId, to: toUserId }, { from: toUserId, to: req.userId }],
      status: { $in: ['pending', 'active'] }
    });
    if (existing) return res.status(400).json({ error: 'Challenge déjà en cours.' });
    const c = new Challenge({ from: req.userId, to: toUserId });
    await c.save();
    res.status(201).json(c);
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Accepter un challenge
router.post('/:id/accept', authenticate, async (req, res) => {
  try {
    const c = await Challenge.findById(req.params.id);
    if (!c || c.to !== req.userId) return res.status(404).json({ error: 'Introuvable.' });
    c.status = 'active';
    c.startDate = new Date();
    await c.save();
    res.json(c);
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Déclarer la fin (le créateur ou l'adversaire peut vérifier les streaks)
router.post('/:id/check', authenticate, async (req, res) => {
  try {
    const c = await Challenge.findById(req.params.id);
    if (!c || c.status !== 'active') return res.status(404).json({ error: 'Introuvable.' });
    const fromStreak = await calcStreak(c.from);
    const toStreak   = await calcStreak(c.to);
    c.fromStreak = fromStreak;
    c.toStreak   = toStreak;
    await c.save();
    res.json({ fromStreak, toStreak, challenge: c });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Abandonner / annuler
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const c = await Challenge.findById(req.params.id);
    if (!c) return res.status(404).json({ error: 'Introuvable.' });
    if (c.from !== req.userId && c.to !== req.userId) return res.status(403).json({ error: 'Interdit.' });
    c.status = 'finished';
    c.winner = c.from === req.userId ? c.to : c.from; // l'autre gagne par abandon
    await c.save();
    res.json({ message: 'Challenge abandonné.', winner: c.winner });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Mes challenges
router.get('/mine', authenticate, async (req, res) => {
  try {
    const challenges = await Challenge.find({
      $or: [{ from: req.userId }, { to: req.userId }]
    }).sort({ date: -1 }).limit(20);
    res.json(challenges);
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports = router;
