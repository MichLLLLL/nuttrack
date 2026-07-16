require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const path = require('path');

const authRoutes = require('./routes/auth');
const sessionRoutes = require('./routes/sessions');
const usersRoutes = require('./routes/users');

const app = express();
app.use(bodyParser.json());

// Activer la détection de l'IP réelle (proxy, etc.)
app.set('trust proxy', true);

// Connexion à MongoDB
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('MongoDB connecté'))
    .catch(err => console.error(err));

// Routes API
app.use('/api/auth', authRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/users', usersRoutes);

// Servir les fichiers statiques
app.use(express.static(path.join(__dirname, 'frontend')));

// Route par défaut pour servir index.html
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'index.html'));
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`Serveur démarré sur le port http://localhost:${PORT}`));