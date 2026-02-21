import mongoose from 'mongoose';

const achievementSchema = new mongoose.Schema({
  key: { type: String, unique: true, required: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  icon: { type: String, default: '🏆' },
  xpBonus: { type: Number, default: 0 },
  unlockedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Player' }],
}, { timestamps: true });

export default mongoose.model('Achievement', achievementSchema);
