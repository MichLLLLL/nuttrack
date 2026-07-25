const mongoose = require('mongoose');

const reactionSchema = new mongoose.Schema({
  sessionId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
  fromUserId: { type: Number, required: true },
  emoji:      { type: String, required: true }, // ex: '😂', '💪', '😬'
  date:       { type: Date, default: Date.now },
});

reactionSchema.index({ sessionId: 1, fromUserId: 1 }, { unique: true });

module.exports = mongoose.model('Reaction', reactionSchema);
