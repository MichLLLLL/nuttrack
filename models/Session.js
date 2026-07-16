const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
    username:  { type: String, required: true },
    userId:    { type: Number, required: true },
    rating:    { type: Number, required: true, min: 1, max: 5 },
    date:      { type: Date, default: Date.now },
    com:       { type: String, default: '' },
    duration:  { type: Number, default: 0 }, // en millisecondes
    lat:       { type: Number, default: null },
    lng:       { type: Number, default: null },
    city:      { type: String, default: '' },
});

module.exports = mongoose.model('Session', sessionSchema);