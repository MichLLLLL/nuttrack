require('dotenv').config();
const express    = require('express');
const mongoose   = require('mongoose');
const bodyParser = require('body-parser');
const path       = require('path');

const authRoutes       = require('./routes/auth');
const sessionRoutes    = require('./routes/sessions');
const usersRoutes      = require('./routes/users');
const friendRoutes     = require('./routes/friends');
const challengeRoutes  = require('./routes/challenges');
const reactionRoutes   = require('./routes/reactions');

const app = express();
app.use(bodyParser.json());
app.set('trust proxy', true);

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connecté'))
  .catch(err => console.error(err));

app.use('/api/auth',       authRoutes);
app.use('/api/sessions',   sessionRoutes);
app.use('/api/users',      usersRoutes);
app.use('/api/friends',    friendRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/reactions',  reactionRoutes);

// Health check (keep-alive Render + Atlas)
app.get('/health', async (req, res) => {
  try {
    await mongoose.connection.db.admin().ping();
    res.json({ status: 'ok' });
  } catch { res.status(500).json({ status: 'error' }); }
});

app.use(express.static(path.join(__dirname, 'frontend')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'frontend', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Serveur démarré sur le port ${PORT}`));
