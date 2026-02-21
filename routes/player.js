import express from 'express';
import auth from '../middleware/auth.js';
import Player from '../models/Player.js';

const router = express.Router();

// Get current player profile
router.get('/me', auth, async (req, res) => {
  try {
    const player = await Player.findById(req.player._id)
      .select('-password')
      .populate('achievements');
    res.json(player);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Allocate stat points
router.post('/stats/allocate', auth, async (req, res) => {
  try {
    const { stat, points } = req.body;
    const validStats = ['strength', 'intelligence', 'agility', 'endurance', 'charisma'];

    if (!validStats.includes(stat)) return res.status(400).json({ message: 'Invalid stat' });
    if (points <= 0) return res.status(400).json({ message: 'Points must be positive' });

    // Use fresh DB copy for both validation and update to avoid stale JWT data
    const player = await Player.findById(req.player._id);
    if (points > player.statPoints) {
      return res.status(400).json({ message: 'Not enough stat points' });
    }
    player.stats[stat] += points;
    player.statPoints -= points;
    await player.save();

    res.json({ stats: player.stats, statPoints: player.statPoints });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Top hunters leaderboard
router.get('/leaderboard', auth, async (req, res) => {
  try {
    const players = await Player.find()
      .select('username level rank totalXP title streak')
      .sort({ totalXP: -1 })
      .limit(10);
    res.json(players);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
