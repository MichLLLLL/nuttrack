require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const bcrypt = require('bcrypt');

const router = express.Router();

function generateUserId() {
    return Math.floor(1000000000 + Math.random() * 9000000000);
}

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

// Inscription
router.post('/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        const ip = req.ip;
        const date = new Date();

        // Générer un userId unique
        let userId = generateUserId();
        while (await User.findOne({ userId })) {
            userId = generateUserId();
        }

        const user = new User({ username, password, ip: [ip], userId, date });
        await user.save();
        res.status(201).json({ message: 'Utilisateur enregistré', userId });
    } catch (err) {
        if (err.code === 11000) {
            res.status(400).json({ error: "Ce nom d'utilisateur est déjà pris." });
        } else {
            res.status(500).json({ error: "Erreur lors de l'inscription" });
        }
    }
});

// Auto-login via IP
router.post('/auto-login', async (req, res) => {
    try {
        const clientIP = req.ip;
        const user = await User.findOne({ ip: clientIP });
        if (!user) {
            return res.status(401).json({ error: "Aucun utilisateur trouvé avec cette IP." });
        }
        const token = jwt.sign({ userId: user.userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, userId: user.userId, username: user.username });
    } catch (err) {
        res.status(500).json({ error: "Erreur lors de la connexion automatique." });
    }
});

// Connexion
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username });

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: 'Identifiants incorrects' });
        }

        const ip = req.ip;
        if (!user.ip.includes(ip)) {
            user.ip.push(ip);
            await user.save();
        }

        const token = jwt.sign({ userId: user.userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, userId: user.userId, username: user.username });
    } catch (err) {
        res.status(500).json({ error: 'Erreur lors de la connexion' });
    }
});

// Récupérer l'utilisateur courant
router.get('/user', authenticate, async (req, res) => {
    try {
        const user = await User.findOne({ userId: req.userId }).select('-password -ip');
        res.json(user);
    } catch (err) {
        res.status(500).json({ error: 'Erreur lors de la récupération' });
    }
});

// Mettre à jour le commentaire "av" de l'utilisateur
router.post('/av', authenticate, async (req, res) => {
    try {
        const { av } = req.body;
        await User.findOneAndUpdate({ userId: req.userId }, { av });
        res.json({ message: 'Commentaire mis à jour' });
    } catch (err) {
        res.status(500).json({ error: 'Erreur lors de la mise à jour' });
    }
});

module.exports = router;