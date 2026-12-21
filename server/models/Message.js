const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  match: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true },
  user:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text:  { type: String, required: true, maxlength: 1000 },
}, { timestamps: true });

messageSchema.index({ match: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('Message', messageSchema);
