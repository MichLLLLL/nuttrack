const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    ip: { type: [String], default: [] }, // Tableau d'adresses IP
    userId: { type: Number, unique: true }, // ID unique de l'utilisateur
    date: { type: Date, required: true },
    av: { type: String, default: "" } // Texte supplémentaire (par exemple, commentaire utilisateur)
});

// Hacher le mot de passe avant de sauvegarder
UserSchema.pre('save', async function (next) {
    if (!this.isModified('password')) return next();
    this.password = await bcrypt.hash(this.password, 10);
    next();
});

module.exports = mongoose.model('User', UserSchema);
