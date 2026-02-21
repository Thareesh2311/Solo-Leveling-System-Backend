import express from 'express';
import auth from '../middleware/auth.js';
import Achievement from '../models/Achievement.js';
import Player from '../models/Player.js';
import Quest from '../models/Quest.js';

const router = express.Router();

// Seed achievements into DB
export const seedAchievements = async () => {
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

  for (const ach of achievements) {
    await Achievement.findOneAndUpdate({ key: ach.key }, ach, { upsert: true, new: true });
  }
};

// Check and grant achievements to a player (returns newly unlocked)
export const checkAndGrantAchievements = async (player) => {
  const allAchievements = await Achievement.find();
  const playerAchievementIds = player.achievements.map(a => a.toString());
  const newlyUnlocked = [];

  const questCount = await Quest.countDocuments({
    player: player._id, completed: true
  });

  const maxStat = Math.max(...Object.values(player.stats));

  for (const ach of allAchievements) {
    if (playerAchievementIds.includes(ach._id.toString())) continue;

    let unlock = false;

    switch (ach.key) {
      case 'first_quest': unlock = questCount >= 1; break;
      case 'level_10': unlock = player.level >= 10; break;
      case 'level_25': unlock = player.level >= 25; break;
      case 'level_50': unlock = player.level >= 50; break;
      case 'streak_7': unlock = player.streak >= 7; break;
      case 'streak_30': unlock = player.streak >= 30; break;
      case 'streak_100': unlock = player.streak >= 100; break;
      case 'stat_100': unlock = maxStat >= 100; break;
      case 'quests_10': unlock = questCount >= 10; break;
      case 'quests_100': unlock = questCount >= 100; break;
      case 'rank_s': unlock = player.rank === 'S'; break;
    }

    if (unlock) {
      player.achievements.push(ach._id);
      player.addXP(ach.xpBonus);
      newlyUnlocked.push({ title: ach.title, description: ach.description, icon: ach.icon });
    }
  }

  return newlyUnlocked;
};

// Get all achievements (with unlock status)
router.get('/', auth, async (req, res) => {
  try {
    const player = await Player.findById(req.player._id).populate('achievements');
    const allAchievements = await Achievement.find();
    const unlockedIds = player.achievements.map(a => a._id.toString());

    const result = allAchievements.map(ach => ({
      ...ach.toObject(),
      unlocked: unlockedIds.includes(ach._id.toString()),
    }));

    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
