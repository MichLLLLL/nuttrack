require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const Reaction = require('../models/Reaction');
const Session = require('../models/Session');
const FriendRequest = require('../models/FriendRequest');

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

const ALLOWED_EMOJIS = ['😂','💪','😬','🫠','🏆','😮','🔥','💀','🤡','👏'];

// Ajouter / changer une réaction
router.post('/:sessionId', authenticate, async (req, res) => {
  try {
    const { emoji } = req.body;
    if (!ALLOWED_EMOJIS.includes(emoji)) return res.status(400).json({ error: 'Emoji non autorisé.' });
    const session = await Session.findById(req.params.sessionId);
    if (!session) return res.status(404).json({ error: 'Session introuvable.' });
    // Vérifier que le réacteur est ami avec l'auteur (ou est l'auteur)
    if (session.userId !== req.userId) {
      const areFriends = await FriendRequest.findOne({
        $or: [{ from: req.userId, to: session.userId }, { from: session.userId, to: req.userId }],
        status: 'accepted'
      });
      if (!areFriends) return res.status(403).json({ error: 'Réservé aux amis.' });
    }
    // Upsert
    const reaction = await Reaction.findOneAndUpdate(
      { sessionId: req.params.sessionId, fromUserId: req.userId },
      { emoji, date: new Date() },
      { upsert: true, new: true }
    );
    res.json(reaction);
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Supprimer sa réaction
router.delete('/:sessionId', authenticate, async (req, res) => {
  try {
    await Reaction.deleteOne({ sessionId: req.params.sessionId, fromUserId: req.userId });
    res.json({ message: 'Réaction supprimée.' });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Récupérer les réactions d'une session
router.get('/:sessionId', authenticate, async (req, res) => {
  try {
    const reactions = await Reaction.find({ sessionId: req.params.sessionId });
    res.json(reactions);
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

// Récupérer les réactions de plusieurs sessions (bulk)
router.post('/bulk', authenticate, async (req, res) => {
  try {
    const { sessionIds } = req.body;
    if (!Array.isArray(sessionIds)) return res.status(400).json({ error: 'sessionIds requis.' });
    const reactions = await Reaction.find({ sessionId: { $in: sessionIds } });
    res.json(reactions);
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports = router;
