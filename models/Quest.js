import mongoose from 'mongoose';

const questSchema = new mongoose.Schema({
  player: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', required: true },

  title: { type: String, required: true },
  description: { type: String, default: '' },

  // Quest type
  type: {
    type: String,
    enum: ['daily', 'weekly', 'main', 'side'],
    default: 'daily'
  },

  difficulty: {
    type: String,
    enum: ['E', 'D', 'C', 'B', 'A', 'S'],
    default: 'E'
  },

  // Which stat this quest improves
  statReward: {
    type: String,
    enum: ['strength', 'intelligence', 'agility', 'endurance', 'charisma'],
    required: true
  },

  // XP reward based on difficulty
  xpReward: { type: Number, default: 50 },
  statPoints: { type: Number, default: 1 },

  // Status
  completed: { type: Boolean, default: false },
  completedAt: { type: Date, default: null },

  // For recurring quests
  dueDate: { type: Date, default: null },
  isRecurring: { type: Boolean, default: true },
  aiGenerated: { type: Boolean, default: false },

}, { timestamps: true });

// Calculate XP based on difficulty
questSchema.pre('save', function (next) {
  const xpMap = { E: 50, D: 100, C: 200, B: 400, A: 800, S: 1600 };
  const statMap = { E: 1, D: 2, C: 3, B: 5, A: 8, S: 13 };
  if (this.isModified('difficulty')) {
    this.xpReward = xpMap[this.difficulty];
    this.statPoints = statMap[this.difficulty];
  }
  next();
});

export default mongoose.model('Quest', questSchema);
