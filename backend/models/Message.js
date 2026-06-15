const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  conversation: { type: String, required: true }, // sorted userId1_userId2
  sender:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text:         { type: String, required: true, trim: true },
  read:         { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('Message', messageSchema);
