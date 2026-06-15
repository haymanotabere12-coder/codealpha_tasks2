const express      = require('express');
const Post         = require('../models/Post');
const Notification = require('../models/Notification');
const protect      = require('../middleware/auth');
const upload       = require('../middleware/upload');

const router = express.Router();

const populatePost = (q) =>
  q.populate('user', 'name username avatar')
   .populate('comments.user', 'name username avatar')
   .populate('likes', 'name username');

// GET /api/posts/feed  – posts from followed users + own
router.get('/feed', protect, async (req, res) => {
  try {
    const ids = [...req.user.following, req.user._id];
    const posts = await populatePost(
      Post.find({ user: { $in: ids } }).sort({ createdAt: -1 }).limit(50)
    );
    res.json(posts);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/posts/explore  – all recent posts
router.get('/explore', protect, async (req, res) => {
  try {
    const posts = await populatePost(
      Post.find().sort({ createdAt: -1 }).limit(50)
    );
    res.json(posts);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/posts/saved
router.get('/saved', protect, async (req, res) => {
  try {
    const posts = await populatePost(
      Post.find({ saves: req.user._id }).sort({ createdAt: -1 })
    );
    res.json(posts);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/posts/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const post = await populatePost(Post.findById(req.params.id));
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
    res.json(post);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/posts
router.post('/', protect, upload.single('image'), async (req, res) => {
  try {
    const { text } = req.body;
    if (!text && !req.file)
      return res.status(400).json({ success: false, message: 'Post needs text or image' });

    const post = await Post.create({
      user:  req.user._id,
      text:  text || '',
      image: req.file ? `/uploads/${req.file.filename}` : '',
    });
    const populated = await populatePost(Post.findById(post._id));

    const io = req.app.get('io');
    io.emit('post:created', populated);

    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/posts/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Not found' });
    if (String(post.user) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not authorized' });
    await post.deleteOne();
    req.app.get('io').emit('post:deleted', { _id: post._id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/posts/:id/like
router.post('/:id/like', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Not found' });

    const liked = post.likes.includes(req.user._id);
    if (liked) {
      post.likes.pull(req.user._id);
    } else {
      post.likes.addToSet(req.user._id);
      if (String(post.user) !== String(req.user._id)) {
        const io    = req.app.get('io');
        const notif = await Notification.create({
          recipient: post.user,
          sender:    req.user._id,
          type:      'like',
          post:      post._id,
          message:   `${req.user.name} liked your post`,
        });
        io.to(`user:${post.user}`).emit('notification', notif);
      }
    }
    await post.save();
    res.json({ liked: !liked, count: post.likes.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/posts/:id/save
router.post('/:id/save', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Not found' });

    const saved = post.saves.includes(req.user._id);
    saved ? post.saves.pull(req.user._id) : post.saves.addToSet(req.user._id);
    await post.save();
    res.json({ saved: !saved });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/posts/:id/comments
router.post('/:id/comments', protect, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ success: false, message: 'Text required' });

    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Not found' });

    post.comments.push({ user: req.user._id, text });
    await post.save();

    if (String(post.user) !== String(req.user._id)) {
      const io    = req.app.get('io');
      const notif = await Notification.create({
        recipient: post.user,
        sender:    req.user._id,
        type:      'comment',
        post:      post._id,
        message:   `${req.user.name} commented on your post`,
      });
      io.to(`user:${post.user}`).emit('notification', notif);
    }

    const updated = await populatePost(Post.findById(post._id));
    res.status(201).json(updated);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/posts/:id/comments/:commentId
router.delete('/:id/comments/:commentId', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Not found' });

    const comment = post.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });
    if (String(comment.user) !== String(req.user._id) && String(post.user) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not authorized' });

    comment.deleteOne();
    await post.save();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
