require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const FriendRequest = require('../models/FriendRequest');

const router = express.Router();

const authenticate = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Token requis' });
    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        req.userId = payload.userId;
        next();
    } catch {
        res.status(401).json({ error: 'Token invalide' });
    }
};

// Envoyer une demande d'ami via userId
router.post('/request', authenticate, async (req, res) => {
    try {
        const { toUserId } = req.body;
        if (toUserId === req.userId) return res.status(400).json({ error: 'Tu ne peux pas t\'ajouter toi-même.' });
        const target = await User.findOne({ userId: toUserId });
        if (!target) return res.status(404).json({ error: 'Utilisateur introuvable.' });
        const existing = await FriendRequest.findOne({
            $or: [{ from: req.userId, to: toUserId }, { from: toUserId, to: req.userId }]
        });
        if (existing) return res.status(400).json({ error: 'Demande déjà existante.' });
        const fr = new FriendRequest({ from: req.userId, to: toUserId });
        await fr.save();
        res.status(201).json({ message: 'Demande envoyée !' });
    } catch (err) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
});

// Répondre à une demande (accept / decline)
router.post('/respond', authenticate, async (req, res) => {
    try {
        const { fromUserId, action } = req.body; // action: 'accepted' | 'declined'
        const fr = await FriendRequest.findOne({ from: fromUserId, to: req.userId, status: 'pending' });
        if (!fr) return res.status(404).json({ error: 'Demande introuvable.' });
        fr.status = action === 'accepted' ? 'accepted' : 'declined';
        await fr.save();
        res.json({ message: `Demande ${fr.status}.` });
    } catch (err) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
});

// Supprimer un ami
router.delete('/remove', authenticate, async (req, res) => {
    try {
        const { friendUserId } = req.body;
        await FriendRequest.deleteOne({
            $or: [
                { from: req.userId, to: friendUserId },
                { from: friendUserId, to: req.userId }
            ],
            status: 'accepted'
        });
        res.json({ message: 'Ami supprimé.' });
    } catch (err) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
});

// Mes amis (accepted)
router.get('/mine', authenticate, async (req, res) => {
    try {
        const requests = await FriendRequest.find({
            $or: [{ from: req.userId }, { to: req.userId }],
            status: 'accepted'
        });
        const friendIds = requests.map(r => r.from === req.userId ? r.to : r.from);
        const friends = await User.find({ userId: { $in: friendIds } }).select('-password -ip');
        res.json(friends);
    } catch (err) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
});

// Demandes reçues en attente
router.get('/pending', authenticate, async (req, res) => {
    try {
        const pending = await FriendRequest.find({ to: req.userId, status: 'pending' });
        const fromIds = pending.map(r => r.from);
        const users = await User.find({ userId: { $in: fromIds } }).select('-password -ip');
        const result = pending.map(r => ({
            requestId: r._id,
            from: users.find(u => u.userId === r.from),
            date: r.date
        }));
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
});

// Statut d'amitié avec un utilisateur
router.get('/status/:targetId', authenticate, async (req, res) => {
    try {
        const targetId = parseInt(req.params.targetId);
        const fr = await FriendRequest.findOne({
            $or: [{ from: req.userId, to: targetId }, { from: targetId, to: req.userId }]
        });
        if (!fr) return res.json({ status: 'none' });
        res.json({ status: fr.status, direction: fr.from === req.userId ? 'sent' : 'received' });
    } catch (err) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
});

module.exports = router;
