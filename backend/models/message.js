const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    sessionId: {
        type: String,
        required: true,
        index: true
    },
    sender: {
        type: String,
        enum: ['User', 'Owner'],
        required: true
    },
    message: {
        type: String,
        required: true
    },
    ts: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Message', messageSchema);