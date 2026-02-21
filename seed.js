// Run: node seed.js
// Seeds the achievements collection

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const achievements = [
  { key: 'first_quest', title: 'First Blood', description: 'Complete your first quest', icon: '⚔️', xpBonus: 50 },
  { key: 'level_10', title: 'Awakened Hunter', description: 'Reach level 10', icon: '🌟', xpBonus: 200 },
  { key: 'level_25', title: 'Elite Hunter', description: 'Reach level 25', icon: '💫', xpBonus: 500 },
  { key: 'level_50', title: 'S-Rank Hunter', description: 'Reach level 50', icon: '👑', xpBonus: 2000 },
  { key: 'streak_7', title: 'Week Warrior', description: '7-day streak', icon: '🔥', xpBonus: 100 },
  { key: 'streak_30', title: 'Iron Will', description: '30-day streak', icon: '⚡', xpBonus: 500 },
  { key: 'streak_100', title: 'Unstoppable', description: '100-day streak', icon: '🌪️', xpBonus: 2000 },
  { key: 'stat_100', title: 'Specialist', description: 'Reach 100 in any stat', icon: '💪', xpBonus: 300 },
  { key: 'quests_10', title: 'Quest Seeker', description: 'Complete 10 quests', icon: '📜', xpBonus: 100 },
  { key: 'quests_100', title: 'Dungeon Master', description: 'Complete 100 quests', icon: '🏰', xpBonus: 1000 },
  { key: 'rank_s', title: 'Shadow Monarch', description: 'Reach S-Rank', icon: '👥', xpBonus: 5000 },
];

const AchievementSchema = new mongoose.Schema({
  key: { type: String, unique: true },
  title: String,
  description: String,
  icon: String,
  xpBonus: Number,
  unlockedBy: [mongoose.Schema.Types.ObjectId],
}, { timestamps: true });

const Achievement = mongoose.model('Achievement', AchievementSchema);

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/solo-leveling')
  .then(async () => {
    for (const ach of achievements) {
      await Achievement.findOneAndUpdate({ key: ach.key }, ach, { upsert: true, new: true });
      console.log(`✅ ${ach.title}`);
    }
    console.log('\n🗡️  Achievements seeded!');
    process.exit(0);
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
