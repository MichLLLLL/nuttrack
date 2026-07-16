require('dotenv').config();
const express = require('express');
const jwt     = require('jsonwebtoken');
const Session = require('../models/Session');
const User    = require('../models/User');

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

// Reverse geocoding léger via Nominatim (OpenStreetMap) — gratuit, pas de clé requise
async function getCityFromCoords(lat, lng) {
    try {
        const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=10&addressdetails=1`;
        const res = await fetch(url, {
            headers: { 'User-Agent': 'NutCount/1.0 (contact@example.com)' }
        });
        const data = await res.json();
        const addr = data.address || {};
        return addr.city || addr.town || addr.village || addr.county || addr.state || 'Inconnu';
    } catch {
        return 'Inconnu';
    }
}

// Ajouter une session
router.post('/', authenticate, async (req, res) => {
    try {
        const { rating, com, duration, lat, lng } = req.body;
        const user = await User.findOne({ userId: req.userId });
        if (!user) return res.status(404).json({ error: 'Utilisateur non trouvé' });

        let city = '';
        if (lat != null && lng != null) {
            city = await getCityFromCoords(lat, lng);
        }

        const session = new Session({
            username: user.username,
            userId:   user.userId,
            rating,
            date:     new Date(),
            com:      com || '',
            duration: duration || 0,
            lat:      lat ?? null,
            lng:      lng ?? null,
            city,
        });

        await session.save();
        res.status(201).json({ message: 'Session enregistrée', session });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Erreur lors de l'ajout de la session" });
    }
});

// Toutes les sessions (public)
router.get('/all', async (req, res) => {
    try {
        const sessions = await Session.find().sort({ date: -1 });
        res.json(sessions);
    } catch (err) {
        res.status(500).json({ error: 'Erreur lors de la récupération' });
    }
});

// Sessions de l'utilisateur connecté
router.get('/', authenticate, async (req, res) => {
    try {
        const sessions = await Session.find({ userId: req.userId }).sort({ date: -1 });
        res.json(sessions);
    } catch (err) {
        res.status(500).json({ error: 'Erreur lors de la récupération' });
    }
});

module.exports = router;