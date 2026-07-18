require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const path = require('path');

const authRoutes    = require('./routes/auth');
const sessionRoutes = require('./routes/sessions');
const usersRoutes   = require('./routes/users');
const friendRoutes  = require('./routes/friends');

const app = express();
app.use(bodyParser.json());
app.set('trust proxy', true);

mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('MongoDB connecté'))
    .catch(err => console.error(err));

app.use('/api/auth',    authRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/users',   usersRoutes);
app.use('/api/friends', friendRoutes);

app.use(express.static(path.join(__dirname, 'frontend')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'frontend', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Serveur démarré sur le port http://localhost:${PORT}`));