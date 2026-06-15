const express      = require('express');
const User         = require('../models/User');
const Post         = require('../models/Post');
const Notification = require('../models/Notification');
const protect      = require('../middleware/auth');
const upload       = require('../middleware/upload');

const router = express.Router();

// GET /api/users/search?q=
router.get('/search', protect, async (req, res) => {
  try {
    const q = req.query.q || '';
    const users = await User.find({
      $or: [
        { username: { $regex: q, $options: 'i' } },
        { name:     { $regex: q, $options: 'i' } },
      ],
      _id: { $ne: req.user._id },
    }).select('-password').limit(20);
    res.json(users);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/users/suggestions
router.get('/suggestions', protect, async (req, res) => {
  try {
    const users = await User.find({
      _id: { $ne: req.user._id, $nin: req.user.following },
    }).select('-password').limit(5);
    res.json(users);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/users/:username
router.get('/:username', protect, async (req, res) => {
  try {
    const user = await User.findOne({ username: req.params.username })
      .select('-password')
      .populate('followers', 'name username avatar')
      .populate('following', 'name username avatar');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const posts = await Post.find({ user: user._id })
      .populate('user', 'name username avatar')
      .sort({ createdAt: -1 });
    res.json({ user, posts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/users/profile  – update profile
router.put('/profile', protect, upload.single('avatar'), async (req, res) => {
  try {
    const { name, bio, website } = req.body;
    const update = {};
    if (name)    update.name    = name;
    if (bio !== undefined) update.bio = bio;
    if (website !== undefined) update.website = website;
    if (req.file) update.avatar = `/uploads/${req.file.filename}`;

    const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select('-password');
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users/:id/follow
router.post('/:id/follow', protect, async (req, res) => {
  try {
    if (req.params.id === String(req.user._id))
      return res.status(400).json({ success: false, message: "Can't follow yourself" });

    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    const isFollowing = req.user.following.includes(req.params.id);

    if (isFollowing) {
      // Unfollow
      await User.findByIdAndUpdate(req.user._id, { $pull: { following: req.params.id } });
      await User.findByIdAndUpdate(req.params.id,  { $pull: { followers: req.user._id } });
      res.json({ success: true, following: false });
    } else {
      // Follow
      await User.findByIdAndUpdate(req.user._id, { $addToSet: { following: req.params.id } });
      await User.findByIdAndUpdate(req.params.id,  { $addToSet: { followers: req.user._id } });

      // Notify
      const io = req.app.get('io');
      const notif = await Notification.create({
        recipient: req.params.id,
        sender:    req.user._id,
        type:      'follow',
        message:   `${req.user.name} started following you`,
      });
      io.to(`user:${req.params.id}`).emit('notification', notif);

      res.json({ success: true, following: true });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
