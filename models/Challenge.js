const mongoose = require('mongoose');

const challengeSchema = new mongoose.Schema({
  from:       { type: Number, required: true },   // userId créateur
  to:         { type: Number, required: true },   // userId adversaire
  status:     { type: String, enum: ['pending','active','finished'], default: 'pending' },
  startDate:  { type: Date },
  fromStreak: { type: Number, default: 0 },       // jours de streak du créateur
  toStreak:   { type: Number, default: 0 },       // jours de streak de l'adversaire
  winner:     { type: Number, default: null },    // userId du gagnant
  date:       { type: Date, default: Date.now },
});

module.exports = mongoose.model('Challenge', challengeSchema);
