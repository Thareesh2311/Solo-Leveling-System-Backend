import express from 'express';
import auth from '../middleware/auth.js';
import Quest from '../models/Quest.js';
import Player from '../models/Player.js';
import { checkAndGrantAchievements } from './achievements.js';

const router = express.Router();

// ── Helpers ────────────────────────────────────────────────────
const XP_MAP   = { E: 50, D: 100, C: 200, B: 400, A: 800, S: 1600 };
const STAT_MAP = { E: 1,  D: 2,   C: 3,   B: 5,   A: 8,  S: 13   };
const VALID_STATS = ['strength','intelligence','agility','endurance','charisma'];
const VALID_DIFFS = ['E','D','C','B','A','S'];

// ── Get all quests ─────────────────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const { type, completed } = req.query;
    const filter = { player: req.player._id };
    if (type) filter.type = type;
    if (completed !== undefined) filter.completed = completed === 'true';
    const quests = await Quest.find(filter).sort({ createdAt: -1 });
    res.json(quests);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Create quest manually ──────────────────────────────────────
router.post('/', auth, async (req, res) => {
  try {
    const { title, description, type, difficulty, statReward } = req.body;
    if (!title || !statReward) return res.status(400).json({ message: 'Title and stat reward required' });
    const diff = difficulty || 'E';
    const quest = await Quest.create({
      player: req.player._id,
      title, description,
      type: type || 'daily',
      difficulty: diff,
      statReward,
      xpReward: XP_MAP[diff],
      statPoints: STAT_MAP[diff],
    });
    res.status(201).json(quest);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Complete quest ─────────────────────────────────────────────
router.post('/:id/complete', auth, async (req, res) => {
  try {
    const quest = await Quest.findOne({ _id: req.params.id, player: req.player._id });
    if (!quest) return res.status(404).json({ message: 'Quest not found' });
    if (quest.completed) return res.status(400).json({ message: 'Quest already completed' });
    quest.completed = true;
    quest.completedAt = new Date();
    await quest.save();
    const player = await Player.findById(req.player._id);
    const xpResult = player.addXP(quest.xpReward);
    player.stats[quest.statReward] += quest.statPoints;
    const newAchievements = await checkAndGrantAchievements(player);
    await player.save();
    res.json({
      message: 'Quest completed!',
      xpGained: xpResult.finalXP,
      bonusMultiplier: xpResult.bonusMultiplier,
      levelUps: xpResult.levelUps,
      statGained: { [quest.statReward]: quest.statPoints },
      newAchievements,
      player: {
        level: player.level, rank: player.rank,
        currentXP: player.currentXP, totalXP: player.totalXP,
        xpToNextLevel: player.xpToNextLevel,
        stats: player.stats, streak: player.streak,
      }
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Delete quest ───────────────────────────────────────────────
router.delete('/:id', auth, async (req, res) => {
  try {
    await Quest.findOneAndDelete({ _id: req.params.id, player: req.player._id });
    res.json({ message: 'Quest deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Reset daily quests ─────────────────────────────────────────
router.post('/reset-daily', auth, async (req, res) => {
  try {
    await Quest.updateMany(
      { player: req.player._id, type: 'daily', isRecurring: true, completed: true },
      { completed: false, completedAt: null }
    );
    res.json({ message: 'Daily quests reset' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Update player goals ────────────────────────────────────────
router.post('/goals', auth, async (req, res) => {
  try {
    const { goals } = req.body;
    if (!Array.isArray(goals)) return res.status(400).json({ message: 'Goals must be an array' });
    const player = await Player.findByIdAndUpdate(req.player._id, { goals }, { new: true });
    res.json({ message: 'Goals updated', goals: player.goals });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Build prompt (all 3 modes) ─────────────────────────────────
function buildPrompt(player, count) {
  const sortedStats  = Object.entries(player.stats).sort((a, b) => a[1] - b[1]);
  const weakestStats = sortedStats.slice(0, 2).map(([s]) => s);
  const goalsText    = player.goals && player.goals.length > 0
    ? `Personal goals: ${player.goals.join(', ')}.`
    : 'No specific goals set.';
  const diffGuide = player.level <= 10 ? 'E and D'
    : player.level <= 25 ? 'D and C'
    : player.level <= 50 ? 'C and B'
    : 'B and A';
  const weakCount   = Math.floor(count * 0.4);
  const goalCount   = Math.floor(count * 0.35);
  const randomCount = Math.max(0, count - weakCount - goalCount);

  return `You are the Solo Leveling System AI — an RPG game master assigning real-world self-improvement quests.

Hunter Profile:
- Name: ${player.username}
- Level: ${player.level} | Rank: ${player.rank} | Streak: ${player.streak} days
- Stats: Strength=${player.stats.strength}, Intelligence=${player.stats.intelligence}, Agility=${player.stats.agility}, Endurance=${player.stats.endurance}, Charisma=${player.stats.charisma}
- Weakest stats: ${weakestStats.join(' and ')}
- ${goalsText}

Generate exactly ${count} daily quests:
- ${weakCount} targeting weakest stats (${weakestStats.join(', ')})
- ${goalCount} aligned with personal goals
- ${randomCount} wild card variety quests

Rules: Be SPECIFIC and ACTIONABLE. Use ${diffGuide} difficulty. Each quest targets one stat. No two quests alike. Descriptions should sound like dramatic RPG quest log entries.

Respond ONLY with a raw JSON array, no markdown:
[{"title":"...","description":"...","difficulty":"D","statReward":"strength","type":"daily"}]`;
}

// ── Core AI generation function (used by route + auto-login) ───
export async function generateAIQuestsForPlayer(playerId, { count = 3, forceRegenerate = false } = {}) {
  const player = await Player.findById(playerId);
  if (!player) throw new Error('Player not found');

  // Guard: already generated today?
  if (!forceRegenerate && player.lastAIGenDate) {
    const today   = new Date(); today.setHours(0, 0, 0, 0);
    const lastGen = new Date(player.lastAIGenDate); lastGen.setHours(0, 0, 0, 0);
    if (today.getTime() === lastGen.getTime()) {
      return { alreadyGenerated: true, quests: [] };
    }
  }

  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY not set in .env');
  }

  const prompt = buildPrompt(player, count);

  // Fallback chain — tries each model in order until one returns a valid response
  // 'openrouter/free' is the safest last resort: auto-picks any available free model
  const FALLBACK_MODELS = [
    process.env.OPENROUTER_MODEL,
    'meta-llama/llama-4-maverick:free',
    'meta-llama/llama-4-scout:free',
    'deepseek/deepseek-r1:free',
    'mistralai/mistral-small-3.1-24b-instruct:free',
    'google/gemini-2.5-pro-exp-03-25:free',
    'openrouter/free',
  ].filter(Boolean);

  let rawText = null;
  let lastError = null;

  for (const model of FALLBACK_MODELS) {
    try {
      console.log(`🤖 Trying model: ${model}`);

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'HTTP-Referer': 'http://localhost:5173',
          'X-Title': 'Solo Leveling System',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        console.warn(`⚠️  Model ${model} failed (${response.status}):`, errText);
        lastError = errText;
        continue;
      }

      const aiData = await response.json();
      console.log(`📦 Response from ${model}:`, JSON.stringify(aiData).slice(0, 200));

      const text = aiData.choices?.[0]?.message?.content?.trim();
      if (!text) {
        console.warn(`⚠️  Model ${model} returned empty content, trying next...`);
        lastError = 'Empty response';
        continue;
      }

      rawText = text;
      console.log(`✅ Success with model: ${model}`);
      break;

    } catch (err) {
      console.warn(`⚠️  Model ${model} threw:`, err.message);
      lastError = err.message;
      continue;
    }
  }

  if (!rawText) {
    throw new Error(`All AI models failed. Last error: ${lastError}`);
  }

  const cleaned = rawText.replace(/```json|```/g, '').trim();

  let questDefs;
  try {
    questDefs = JSON.parse(cleaned);
  } catch {
    console.error('AI JSON parse error. Raw:', rawText);
    throw new Error('AI returned malformed JSON — try again');
  }

  // Delete old incomplete AI quests before inserting fresh set
  await Quest.deleteMany({ player: player._id, aiGenerated: true, completed: false });

  const created = await Quest.insertMany(
    questDefs.map(q => {
      const diff = VALID_DIFFS.includes(q.difficulty) ? q.difficulty : 'D';
      const stat = VALID_STATS.includes(q.statReward) ? q.statReward
        : Object.entries(player.stats).sort((a, b) => a[1] - b[1])[0][0];
      return {
        player: player._id,
        title: q.title,
        description: q.description || '',
        type: 'daily',
        difficulty: diff,
        statReward: stat,
        xpReward: XP_MAP[diff],
        statPoints: STAT_MAP[diff],
        isRecurring: true,
        aiGenerated: true,
      };
    })
  );

  player.lastAIGenDate = new Date();
  await player.save();

  return { alreadyGenerated: false, quests: created };
}

// ── AI Generate route (on-demand button) ──────────────────────
router.post('/ai-generate', auth, async (req, res) => {
  try {
    const { count = 3, forceRegenerate = false } = req.body;
    const result = await generateAIQuestsForPlayer(req.player._id, { count, forceRegenerate });

    if (result.alreadyGenerated) {
      return res.status(400).json({
        message: 'AI quests already generated today.',
        alreadyGenerated: true,
      });
    }

    res.json({ message: `${result.quests.length} AI quests generated!`, quests: result.quests });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

export default router;