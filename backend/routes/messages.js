const express = require('express');
const Message = require('../models/Message');
const User    = require('../models/User');
const protect = require('../middleware/auth');

const router = express.Router();

const convKey = (a, b) => [String(a), String(b)].sort().join('_');

// GET /api/messages/conversations  – list all DM partners
router.get('/conversations', protect, async (req, res) => {
  try {
    const msgs = await Message.aggregate([
      { $match: {
          $or: [{ sender: req.user._id }, { recipient: req.user._id }]
      }},
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$conversation', lastMsg: { $first: '$$ROOT' } } },
      { $sort: { 'lastMsg.createdAt': -1 } },
    ]);

    const conversations = await Promise.all(msgs.map(async ({ lastMsg }) => {
      const otherId = String(lastMsg.sender) === String(req.user._id)
        ? lastMsg.recipient : lastMsg.sender;
      const other   = await User.findById(otherId).select('name username avatar');
      const unread  = await Message.countDocuments({
        conversation: lastMsg.conversation,
        recipient: req.user._id,
        read: false,
      });
      return { user: other, lastMessage: lastMsg.text, unread, conversation: lastMsg.conversation };
    }));

    res.json(conversations);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/messages/:userId  – get conversation with user
router.get('/:userId', protect, async (req, res) => {
  try {
    const key  = convKey(req.user._id, req.params.userId);
    const msgs = await Message.find({ conversation: key })
      .populate('sender', 'name username avatar')
      .sort({ createdAt: 1 });

    // Mark as read
    await Message.updateMany(
      { conversation: key, recipient: req.user._id, read: false },
      { read: true }
    );

    res.json(msgs);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/messages/:userId  – send message
router.post('/:userId', protect, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ success: false, message: 'Text required' });

    const key = convKey(req.user._id, req.params.userId);
    const msg = await Message.create({
      conversation: key,
      sender:    req.user._id,
      recipient: req.params.userId,
      text,
    });
    const populated = await Message.findById(msg._id).populate('sender', 'name username avatar');

    const io = req.app.get('io');
    io.to(`user:${req.params.userId}`).emit('message:received', populated);

    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
