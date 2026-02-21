import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const RANK_THRESHOLDS = {
  E: 0,
  D: 1000,
  C: 3000,
  B: 7000,
  A: 15000,
  S: 30000,
};

const playerSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },

  // Core Progression
  level: { type: Number, default: 1 },
  rank: { type: String, enum: ['E', 'D', 'C', 'B', 'A', 'S'], default: 'E' },
  currentXP: { type: Number, default: 0 },
  totalXP: { type: Number, default: 0 },
  xpToNextLevel: { type: Number, default: 100 },

  // Stats (each tracks separately)
  stats: {
    strength: { type: Number, default: 10 },
    intelligence: { type: Number, default: 10 },
    agility: { type: Number, default: 10 },
    endurance: { type: Number, default: 10 },
    charisma: { type: Number, default: 10 },
  },

  statPoints: { type: Number, default: 0 },

  // Streaks
  streak: { type: Number, default: 0 },
  longestStreak: { type: Number, default: 0 },
  lastActiveDate: { type: Date, default: null },

  // Achievements
  achievements: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Achievement' }],

  // Title
  title: { type: String, default: 'Weak Hunter' },

  // AI Quest Generation
  goals: { type: [String], default: [] }, // e.g. ["build muscle", "study coding"]
  lastAIGenDate: { type: Date, default: null }, // last date AI quests were generated

  createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

// Hash password before save
playerSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

playerSchema.methods.comparePassword = async function (password) {
  return bcrypt.compare(password, this.password);
};

// XP needed for a given level
playerSchema.methods.getXPForLevel = function (level) {
  return Math.floor(100 * Math.pow(1.5, level - 1));
};

// Add XP and handle level up
playerSchema.methods.addXP = function (amount) {
  const bonusMultiplier = 1 + (this.streak * 0.05); // 5% bonus per streak day
  const finalXP = Math.floor(amount * bonusMultiplier);

  this.currentXP += finalXP;
  this.totalXP += finalXP;

  const levelUps = [];

  while (this.currentXP >= this.xpToNextLevel) {
    this.currentXP -= this.xpToNextLevel;
    this.level += 1;
    this.statPoints += 5;
    this.xpToNextLevel = this.getXPForLevel(this.level);
    levelUps.push(this.level);
  }

  // Update rank based on total XP
  const rankEntries = Object.entries(RANK_THRESHOLDS).reverse();
  for (const [rank, threshold] of rankEntries) {
    if (this.totalXP >= threshold) {
      this.rank = rank;
      break;
    }
  }

  return { finalXP, bonusMultiplier, levelUps };
};

// Update streak
playerSchema.methods.updateStreak = function () {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (!this.lastActiveDate) {
    this.streak = 1;
  } else {
    const lastActive = new Date(this.lastActiveDate);
    lastActive.setHours(0, 0, 0, 0);
    const diffDays = Math.floor((today - lastActive) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return; // Already updated today
    if (diffDays === 1) {
      this.streak += 1;
    } else {
      this.streak = 1; // Reset streak
    }
  }

  if (this.streak > this.longestStreak) {
    this.longestStreak = this.streak;
  }

  this.lastActiveDate = today;
};

export default mongoose.model('Player', playerSchema);
