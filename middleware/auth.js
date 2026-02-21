import jwt from 'jsonwebtoken';
import Player from '../models/Player.js';

const auth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'No token, access denied' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    req.player = await Player.findById(decoded.id).select('-password');
    if (!req.player) return res.status(401).json({ message: 'Player not found' });

    next();
  } catch (err) {
    res.status(401).json({ message: 'Invalid token' });
  }
};

export default auth;
