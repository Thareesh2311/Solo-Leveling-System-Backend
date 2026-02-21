import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import playerRoutes from './routes/player.js';
import questRoutes from './routes/quests.js';
import achievementRoutes from './routes/achievements.js';

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/player', playerRoutes);
app.use('/api/quests', questRoutes);
app.use('/api/achievements', achievementRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'Hunter System Online', timestamp: new Date() });
});

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/solo-leveling')
  .then(() => {
    console.log('⚡ MongoDB Connected');
    app.listen(process.env.PORT || 5000, () => {
      console.log(`🗡️  Solo Leveling System running on port ${process.env.PORT || 5000}`);
    });
  })
  .catch(err => console.error('MongoDB connection error:', err));
