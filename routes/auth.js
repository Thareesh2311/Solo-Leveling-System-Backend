import express from 'express';
import jwt from 'jsonwebtoken';
import Player from '../models/Player.js';
import { generateAIQuestsForPlayer } from './quests.js';

const router = express.Router();

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET || 'secret', { expiresIn: '30d' });

const sanitize = (player) => ({
  _id: player._id,
  username: player.username,
  email: player.email,
  level: player.level,
  rank: player.rank,
  currentXP: player.currentXP,
  totalXP: player.totalXP,
  xpToNextLevel: player.xpToNextLevel,
  stats: player.stats,
  statPoints: player.statPoints,
  streak: player.streak,
  longestStreak: player.longestStreak,
  title: player.title,
  achievements: player.achievements,
  goals: player.goals,
  lastAIGenDate: player.lastAIGenDate,
});

// ── Register ──────────────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password)
      return res.status(400).json({ message: 'All fields required' });

    const exists = await Player.findOne({ $or: [{ email }, { username }] });
    if (exists) return res.status(400).json({ message: 'Username or email already taken' });

    const player = await Player.create({ username, email, password });
    player.updateStreak();
    await player.save();

    // Auto-generate first quests in background (don't block response)
    generateAIQuestsForPlayer(player._id, { count: 3 }).catch(err =>
      console.log('Auto-quest generation skipped on register:', err.message)
    );

    res.status(201).json({
      token: generateToken(player._id),
      player: sanitize(player),
      autoQuestsGenerating: true,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Login ─────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const player = await Player.findOne({ email });
    if (!player || !(await player.comparePassword(password))) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    player.updateStreak();
    await player.save();

    // Auto-generate daily quests in background if not done today
    generateAIQuestsForPlayer(player._id, { count: 3 }).catch(err =>
      console.log('Auto-quest generation skipped on login:', err.message)
    );

    res.json({
      token: generateToken(player._id),
      player: sanitize(player),
      autoQuestsGenerating: true,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
