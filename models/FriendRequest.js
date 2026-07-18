const mongoose = require('mongoose');

const friendRequestSchema = new mongoose.Schema({
    from:   { type: Number, required: true },  // userId expéditeur
    to:     { type: Number, required: true },  // userId destinataire
    status: { type: String, enum: ['pending','accepted','declined'], default: 'pending' },
    date:   { type: Date, default: Date.now },
});

friendRequestSchema.index({ from: 1, to: 1 }, { unique: true });

module.exports = mongoose.model('FriendRequest', friendRequestSchema);
