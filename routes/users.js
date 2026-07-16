require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();

// Middleware d'authentification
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

// Récupérer tous les utilisateurs (info publique uniquement)
router.get('/all', authenticate, async (req, res) => {
    try {
        const users = await User.find().select('-password -ip');
        const allusers = users.map(user => ({
            username: user.username,
            userId: user.userId,
            date: user.date,
            av: user.av,
        }));
        res.json(allusers);
    } catch (err) {
        res.status(500).json({ error: 'Erreur lors de la récupération des utilisateurs' });
    }
});

module.exports = router;