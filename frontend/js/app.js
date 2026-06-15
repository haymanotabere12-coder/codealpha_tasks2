/* ======================================================
   SocialHub — Main Application
   ====================================================== */

let socket   = null;
let activeDM = null; // currently open DM userId

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  if (getToken() && getUser()) {
    showApp();
  } else {
    showAuth();
  }
});

// ===== AUTH =====
function showAuth() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('main-app').classList.add('hidden');
}
function showApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('main-app').classList.remove('hidden');
  initApp();
}

document.getElementById('go-register').onclick = () => {
  document.getElementById('login-form').classList.add('hidden');
  document.getElementById('register-form').classList.remove('hidden');
};
document.getElementById('go-login').onclick = () => {
  document.getElementById('register-form').classList.add('hidden');
  document.getElementById('login-form').classList.remove('hidden');
};

document.getElementById('login-btn').onclick = async () => {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl    = document.getElementById('login-error');
  errEl.classList.add('hidden');
  try {
    const data = await AuthAPI.login({ email, password });
    setAuth(data.token, data.user);
    showApp();
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
};

document.getElementById('register-btn').onclick = async () => {
  const name     = document.getElementById('reg-name').value.trim();
  const username = document.getElementById('reg-username').value.trim().toLowerCase().replace(/\s/g,'');
  const email    = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl    = document.getElementById('reg-error');
  errEl.classList.add('hidden');
  try {
    const data = await AuthAPI.register({ name, username, email, password });
    setAuth(data.token, data.user);
    showApp();
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
};

document.getElementById('logout-btn').onclick = () => {
  if (socket) socket.disconnect();
  clearAuth();
  showAuth();
};

// ===== APP INIT =====
function initApp() {
  const user = getUser();
  // Fill sidebar user info
  document.getElementById('sidebar-name').textContent     = user.name;
  document.getElementById('sidebar-username').textContent = '@' + user.username;
  const avatarEls = ['sidebar-avatar','quick-avatar','modal-avatar','edit-avatar-preview'];
  avatarEls.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (user.avatar) { el.src = user.avatar; }
    else { el.style.display = 'none'; }
  });

  initSocket();
  initNav();
  initPostModal();
  initEditProfile();
  initSearch();
  initMobileMenu();
  loadSuggestions();
  navigateTo('feed');
}

// ===== SOCKET =====
function initSocket() {
  socket = io(window.location.origin, { auth: { token: getToken() } });
  socket.on('notification', (n) => {
    updateNotifBadge(1, true);
  });
  socket.on('message:received', (msg) => {
    if (activeDM && String(activeDM) === String(msg.sender._id)) {
      appendChatBubble(msg, false);
    } else {
      updateMsgBadge(1, true);
    }
    refreshConversations();
  });
  socket.on('post:created', (post) => {
    const feed = document.getElementById('feed-posts');
    if (feed && document.getElementById('page-feed').classList.contains('active')) {
      const current = getUser();
      if (String(post.user._id) !== String(current._id)) {
        feed.insertAdjacentHTML('afterbegin', renderPostCard(post, current._id));
        attachPostHandlers(feed);
      }
    }
  });
}

// ===== NAVIGATION =====
function initNav() {
  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const page = link.dataset.page;
      navigateTo(page);
      closeMobileMenu();
    });
  });
}

function navigateTo(page, username) {
  // Mark active nav
  document.querySelectorAll('.nav-item').forEach(l => {
    l.classList.toggle('active', l.dataset.page === page);
  });

  // Hide all pages, show target
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');

  // Load content
  switch (page) {
    case 'feed':          loadFeed(); break;
    case 'explore':       loadExplore(); break;
    case 'notifications': loadNotifications(); break;
    case 'messages':      loadConversations(); break;
    case 'saved':         loadSaved(); break;
    case 'profile':       loadProfile(username || getUser().username); break;
  }
}

// ===== FEED =====
async function loadFeed() {
  const el = document.getElementById('feed-posts');
  el.innerHTML = '<div class="loading-spinner"><i class="fa-solid fa-spinner fa-spin"></i></div>';
  try {
    const posts = await PostAPI.feed();
    if (!posts.length) {
      el.innerHTML = '<div class="empty-state"><i class="fa-solid fa-rss"></i><p>No posts yet. Follow people or create your first post!</p></div>';
      return;
    }
    const uid = getUser()._id;
    el.innerHTML = posts.map(p => renderPostCard(p, uid)).join('');
    attachPostHandlers(el);
  } catch (e) {
    el.innerHTML = `<div class="empty-state"><i class="fa-solid fa-circle-exclamation"></i><p>${e.message}</p></div>`;
  }
}

// ===== EXPLORE =====
async function loadExplore() {
  const el = document.getElementById('explore-posts');
  el.innerHTML = '<div class="loading-spinner"><i class="fa-solid fa-spinner fa-spin"></i></div>';
  try {
    const posts = await PostAPI.explore();
    const uid   = getUser()._id;
    el.innerHTML = posts.length
      ? posts.map(p => renderPostCard(p, uid)).join('')
      : '<div class="empty-state"><i class="fa-solid fa-compass"></i><p>Nothing to explore yet.</p></div>';
    attachPostHandlers(el);
  } catch (e) {
    el.innerHTML = `<div class="empty-state"><p>${e.message}</p></div>`;
  }
}

// ===== SAVED =====
async function loadSaved() {
  const el = document.getElementById('saved-posts');
  el.innerHTML = '<div class="loading-spinner"><i class="fa-solid fa-spinner fa-spin"></i></div>';
  try {
    const posts = await PostAPI.saved();
    const uid   = getUser()._id;
    el.innerHTML = posts.length
      ? posts.map(p => renderPostCard(p, uid)).join('')
      : '<div class="empty-state"><i class="fa-solid fa-bookmark"></i><p>No saved posts yet.</p></div>';
    attachPostHandlers(el);
  } catch {}
}

// ===== POST HANDLERS =====
function attachPostHandlers(container) {
  const uid = getUser()._id;

  // Like
  container.querySelectorAll('.like-btn').forEach(btn => {
    btn.onclick = async () => {
      const postId = btn.dataset.postId;
      try {
        const res = await PostAPI.like(postId);
        btn.classList.toggle('liked', res.liked);
        btn.querySelector('i').className = `fa-${res.liked?'solid':'regular'} fa-heart`;
        btn.querySelector('.like-count').textContent = res.count;
      } catch {}
    };
  });

  // Save
  container.querySelectorAll('.save-btn').forEach(btn => {
    btn.onclick = async () => {
      const postId = btn.dataset.postId;
      try {
        const res = await PostAPI.save(postId);
        btn.classList.toggle('saved', res.saved);
        btn.querySelector('i').className = `fa-${res.saved?'solid':'regular'} fa-bookmark`;
      } catch {}
    };
  });

  // Toggle comments
  container.querySelectorAll('.comment-toggle-btn').forEach(btn => {
    btn.onclick = () => {
      const sec = document.getElementById(`comments-${btn.dataset.postId}`);
      if (sec) sec.classList.toggle('hidden');
    };
  });

  // Submit comment
  container.querySelectorAll('.submit-comment-btn').forEach(btn => {
    btn.onclick = async () => {
      const postId = btn.dataset.postId;
      const input  = container.querySelector(`.comment-input[data-post-id="${postId}"]`);
      if (!input || !input.value.trim()) return;
      try {
        const updated = await PostAPI.comment(postId, input.value.trim());
        input.value = '';
        const sec = document.getElementById(`comments-${postId}`);
        if (sec) sec.innerHTML = renderComments(updated.comments, uid, postId) +
          `<div class="comment-input-row">
            ${avatarHtml(getUser(), 'avatar-xs')}
            <input type="text" placeholder="Write a comment…" class="comment-input" data-post-id="${postId}">
            <button class="btn btn-primary btn-sm submit-comment-btn" data-post-id="${postId}">Post</button>
          </div>`;
        attachPostHandlers(sec);
      } catch {}
    };
  });

  // Enter key for comment
  container.querySelectorAll('.comment-input').forEach(input => {
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        const btn = container.querySelector(`.submit-comment-btn[data-post-id="${input.dataset.postId}"]`);
        btn && btn.click();
      }
    };
  });

  // Delete comment
  container.querySelectorAll('.del-comment-btn').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      try {
        await PostAPI.delComment(btn.dataset.postId, btn.dataset.commentId);
        btn.closest('.comment-item').remove();
      } catch {}
    };
  });

  // Post menu
  container.querySelectorAll('.post-menu-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const menu = document.getElementById(`menu-${btn.dataset.postId}`);
      document.querySelectorAll('.dropdown').forEach(d => { if (d !== menu) d.classList.add('hidden'); });
      menu && menu.classList.toggle('hidden');
    };
  });

  // Delete post
  container.querySelectorAll('.delete-post-btn').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Delete this post?')) return;
      try {
        await PostAPI.delete(btn.dataset.postId);
        btn.closest('.post-card').remove();
      } catch {}
    };
  });

  // Profile links
  container.querySelectorAll('[data-username]').forEach(el => {
    el.onclick = () => {
      const username = el.dataset.username;
      if (username) { navigateTo('profile', username); }
    };
  });

  // Close menus on outside click
  document.onclick = () => {
    document.querySelectorAll('.dropdown').forEach(d => d.classList.add('hidden'));
  };
}

// ===== NEW POST MODAL =====
let postImageFile = null;

function initPostModal() {
  const modal      = document.getElementById('post-modal');
  const textarea   = document.getElementById('post-text');
  const charCount  = document.getElementById('char-count');
  const imgInput   = document.getElementById('post-image-input');
  const preview    = document.getElementById('post-image-preview');
  const previewImg = document.getElementById('preview-img');

  const open = () => {
    modal.classList.remove('hidden');
    textarea.focus();
  };
  const close = () => {
    modal.classList.add('hidden');
    textarea.value = '';
    charCount.textContent = '2000';
    preview.classList.add('hidden');
    postImageFile = null;
    document.getElementById('post-error').classList.add('hidden');
  };

  document.getElementById('new-post-btn').onclick     = open;
  document.getElementById('open-post-modal').onclick  = open;
  document.getElementById('close-post-modal').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };

  textarea.oninput = () => {
    charCount.textContent = 2000 - textarea.value.length;
    charCount.style.color = textarea.value.length > 1900 ? 'var(--danger)' : '';
  };

  imgInput.onchange = () => {
    const file = imgInput.files[0];
    if (!file) return;
    postImageFile = file;
    previewImg.src = URL.createObjectURL(file);
    preview.classList.remove('hidden');
  };
  document.getElementById('remove-img').onclick = () => {
    postImageFile = null;
    imgInput.value = '';
    preview.classList.add('hidden');
  };

  document.getElementById('submit-post-btn').onclick = async () => {
    const text  = textarea.value.trim();
    const errEl = document.getElementById('post-error');
    if (!text && !postImageFile) {
      errEl.textContent = 'Add some text or an image.';
      errEl.classList.remove('hidden');
      return;
    }
    const fd = new FormData();
    if (text) fd.append('text', text);
    if (postImageFile) fd.append('image', postImageFile);
    try {
      const post = await PostAPI.create(fd);
      close();
      // Prepend to feed
      const feed = document.getElementById('feed-posts');
      if (feed && !feed.querySelector('.empty-state')) {
        feed.insertAdjacentHTML('afterbegin', renderPostCard(post, getUser()._id));
        attachPostHandlers(feed);
      } else {
        loadFeed();
      }
    } catch (e) {
      errEl.textContent = e.message;
      errEl.classList.remove('hidden');
    }
  };
}

// ===== NOTIFICATIONS =====
async function loadNotifications() {
  const el = document.getElementById('notifications-list');
  el.innerHTML = '<div class="loading-spinner"><i class="fa-solid fa-spinner fa-spin"></i></div>';
  try {
    const notifs = await NotifAPI.list();
    // Reset badge
    setBadge('notif-badge', 0);

    if (!notifs.length) {
      el.innerHTML = '<div class="empty-state"><i class="fa-regular fa-bell"></i><p>No notifications yet</p></div>';
      return;
    }
    el.innerHTML = notifs.map(renderNotifItem).join('');
  } catch {}
}

document.getElementById('mark-all-read-btn').onclick = async () => {
  await NotifAPI.readAll();
  setBadge('notif-badge', 0);
  loadNotifications();
};

function updateNotifBadge(delta = 0, increment = false) {
  const badge  = document.getElementById('notif-badge');
  const current = parseInt(badge.textContent) || 0;
  const val     = increment ? current + delta : delta;
  setBadge('notif-badge', val);
}

function updateMsgBadge(delta = 0, increment = false) {
  const badge   = document.getElementById('msg-badge');
  const current = parseInt(badge.textContent) || 0;
  const val     = increment ? current + delta : delta;
  setBadge('msg-badge', val);
}

function setBadge(id, count) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = count;
  el.classList.toggle('hidden', count <= 0);
}

// ===== MESSAGES =====
async function loadConversations() {
  const el = document.getElementById('conversations-list');
  try {
    const convs = await MsgAPI.conversations();
    let unreadTotal = 0;
    el.innerHTML = convs.length
      ? convs.map(c => {
          unreadTotal += c.unread || 0;
          return `
          <div class="conv-item" data-user-id="${c.user._id}">
            ${avatarHtml(c.user, 'avatar-sm')}
            <div class="conv-info">
              <div class="name">${esc(c.user.name)}</div>
              <div class="preview">${esc(c.lastMessage)}</div>
            </div>
            ${c.unread ? `<span class="badge">${c.unread}</span>` : ''}
          </div>`;
        }).join('')
      : '<div class="empty-state" style="padding:30px"><p>No conversations yet</p></div>';

    setBadge('msg-badge', unreadTotal);

    el.querySelectorAll('.conv-item').forEach(item => {
      item.onclick = () => openChat(item.dataset.userId);
    });
  } catch {}
}

function refreshConversations() {
  if (document.getElementById('page-messages').classList.contains('active')) {
    loadConversations();
  }
}

async function openChat(userId) {
  activeDM = userId;
  const chatPanel = document.getElementById('chat-panel');

  // Mark conv item active
  document.querySelectorAll('.conv-item').forEach(i => {
    i.classList.toggle('active', i.dataset.userId === userId);
  });

  try {
    const msgs = await MsgAPI.thread(userId);
    const me   = getUser();

    // Get user info from first message or conversations list
    let otherUser = null;
    if (msgs.length) {
      const first = msgs[0];
      otherUser = String(first.sender._id) !== String(me._id) ? first.sender : null;
    }
    if (!otherUser) {
      const convItem = document.querySelector(`.conv-item[data-user-id="${userId}"]`);
      if (convItem) otherUser = { name: convItem.querySelector('.name').textContent, avatar: '' };
    }

    chatPanel.innerHTML = `
      <div class="chat-header">
        ${otherUser ? avatarHtml(otherUser,'avatar-sm') : ''}
        <div class="name">${esc(otherUser?.name||'User')}</div>
        <button class="icon-btn" id="back-to-convs" style="margin-left:auto;display:none"><i class="fa-solid fa-arrow-left"></i></button>
      </div>
      <div class="chat-messages" id="chat-messages">
        ${msgs.map(m => renderBubble(m, me._id)).join('')}
      </div>
      <div class="chat-input-bar">
        <input type="text" id="chat-input" placeholder="Message…">
        <button class="btn btn-primary btn-sm" id="send-msg-btn"><i class="fa-solid fa-paper-plane"></i></button>
      </div>`;

    scrollChatBottom();

    // Mobile: show chat panel
    chatPanel.classList.add('open');
    document.getElementById('back-to-convs').style.display = 'flex';
    document.getElementById('back-to-convs').onclick = () => {
      chatPanel.classList.remove('open');
      activeDM = null;
    };

    document.getElementById('send-msg-btn').onclick = sendMessage;
    document.getElementById('chat-input').onkeydown = e => { if (e.key === 'Enter') sendMessage(); };
  } catch (e) { console.error(e); }
}

async function sendMessage() {
  if (!activeDM) return;
  const input = document.getElementById('chat-input');
  const text  = input?.value.trim();
  if (!text) return;
  input.value = '';
  try {
    const msg = await MsgAPI.send(activeDM, text);
    appendChatBubble(msg, true);
    refreshConversations();
  } catch {}
}

function appendChatBubble(msg, isMine) {
  const container = document.getElementById('chat-messages');
  if (!container) return;
  container.insertAdjacentHTML('beforeend', renderBubble(msg, isMine ? getUser()._id : null));
  scrollChatBottom();
}

function renderBubble(msg, myId) {
  const mine = String(msg.sender._id||msg.sender) === String(myId);
  return `<div class="msg-bubble ${mine?'mine':'theirs'}">
    ${esc(msg.text)}
    <div class="msg-time">${timeAgo(msg.createdAt)}</div>
  </div>`;
}

function scrollChatBottom() {
  const c = document.getElementById('chat-messages');
  if (c) c.scrollTop = c.scrollHeight;
}

// DM search
let dmSearchTimer;
document.getElementById('dm-search').oninput = function() {
  clearTimeout(dmSearchTimer);
  const q   = this.value.trim();
  const res = document.getElementById('dm-search-results');
  if (!q) { res.classList.add('hidden'); return; }
  dmSearchTimer = setTimeout(async () => {
    try {
      const users = await UserAPI.search(q);
      res.classList.toggle('hidden', !users.length);
      res.innerHTML = users.map(u => renderUserItem(u)).join('');
      res.querySelectorAll('.user-item').forEach(item => {
        item.onclick = () => {
          res.classList.add('hidden');
          document.getElementById('dm-search').value = '';
          openChat(item.dataset.username); // will need userId — workaround: store it
        };
      });
      // Better: store userId on each item
      res.querySelectorAll('.user-item').forEach((item, i) => {
        item.dataset.userId = users[i]._id;
        item.onclick = () => {
          res.classList.add('hidden');
          document.getElementById('dm-search').value = '';
          openChat(users[i]._id);
        };
      });
    } catch {}
  }, 350);
};

// ===== PROFILE =====
async function loadProfile(username) {
  const el = document.getElementById('profile-content');
  el.innerHTML = '<div class="loading-spinner"><i class="fa-solid fa-spinner fa-spin"></i></div>';
  try {
    const data = await UserAPI.profile(username);
    const uid  = getUser()._id;
    el.innerHTML = renderProfilePage(data, uid);

    // Follow button
    el.querySelector('.follow-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const res = await UserAPI.follow(btn.dataset.userId);
      btn.textContent = res.following ? 'Following' : 'Follow';
      btn.className   = `btn ${res.following?'btn-ghost':'btn-primary'} btn-sm follow-btn`;
      btn.dataset.userId = btn.dataset.userId;
      loadProfile(username);
    });

    // Edit profile
    el.querySelector('#open-edit-profile')?.addEventListener('click', openEditProfile);

    // Post handlers in profile
    const postsEl = document.getElementById('profile-posts');
    if (postsEl) attachPostHandlers(postsEl);
  } catch (e) {
    el.innerHTML = `<div class="empty-state"><p>${e.message}</p></div>`;
  }
}

// ===== EDIT PROFILE MODAL =====
function initEditProfile() {
  const modal = document.getElementById('edit-profile-modal');
  modal.querySelectorAll('.close-modal').forEach(btn => {
    btn.onclick = () => modal.classList.add('hidden');
  });
  modal.onclick = e => { if (e.target === modal) modal.classList.add('hidden'); };

  document.getElementById('edit-avatar-input').onchange = function() {
    const file = this.files[0];
    if (file) document.getElementById('edit-avatar-preview').src = URL.createObjectURL(file);
  };

  document.getElementById('save-profile-btn').onclick = async () => {
    const fd = new FormData();
    fd.append('name', document.getElementById('edit-name').value.trim());
    fd.append('bio',  document.getElementById('edit-bio').value.trim());
    fd.append('website', document.getElementById('edit-website').value.trim());
    const avatarFile = document.getElementById('edit-avatar-input').files[0];
    if (avatarFile) fd.append('avatar', avatarFile);

    try {
      const res  = await UserAPI.updateProfile(fd);
      const user = getUser();
      const updated = { ...user, ...res.user };
      localStorage.setItem('sh_user', JSON.stringify(updated));
      modal.classList.add('hidden');
      // Refresh profile & sidebar
      document.getElementById('sidebar-name').textContent = updated.name;
      loadProfile(updated.username);
      if (updated.avatar) {
        document.getElementById('sidebar-avatar').src = updated.avatar;
      }
    } catch (e) { alert(e.message); }
  };
}

function openEditProfile() {
  const user = getUser();
  document.getElementById('edit-name').value    = user.name || '';
  document.getElementById('edit-bio').value     = user.bio  || '';
  document.getElementById('edit-website').value = user.website || '';
  const prev = document.getElementById('edit-avatar-preview');
  if (user.avatar) prev.src = user.avatar;
  document.getElementById('edit-profile-modal').classList.remove('hidden');
}

// ===== SEARCH =====
let searchTimer;
function initSearch() {
  // Right sidebar search
  document.getElementById('global-search').oninput = function() {
    clearTimeout(searchTimer);
    const q   = this.value.trim();
    const res = document.getElementById('global-search-results');
    if (!q) { res.classList.add('hidden'); return; }
    searchTimer = setTimeout(async () => {
      const users = await UserAPI.search(q).catch(() => []);
      res.classList.toggle('hidden', !users.length);
      res.innerHTML = users.map(u => renderUserItem(u)).join('');
      res.querySelectorAll('.user-item').forEach((item, i) => {
        item.onclick = () => {
          res.classList.add('hidden');
          document.getElementById('global-search').value = '';
          navigateTo('profile', users[i].username);
        };
      });
    }, 350);
  };

  // Explore page search
  document.getElementById('search-input').oninput = function() {
    clearTimeout(searchTimer);
    const q   = this.value.trim();
    const res = document.getElementById('search-results');
    if (!q) { res.classList.add('hidden'); return; }
    searchTimer = setTimeout(async () => {
      const users = await UserAPI.search(q).catch(() => []);
      res.classList.toggle('hidden', !users.length);
      res.innerHTML = users.map(u => renderUserItem(u,
        `<button class="btn btn-ghost btn-sm follow-explore" data-user-id="${u._id}">Follow</button>`
      )).join('');
      res.querySelectorAll('.user-item').forEach((item, i) => {
        item.querySelector('.user-item-info').onclick = () => navigateTo('profile', users[i].username);
        item.querySelector('.follow-explore')?.addEventListener('click', async (e) => {
          e.stopPropagation();
          const btn = e.currentTarget;
          const res2 = await UserAPI.follow(btn.dataset.userId).catch(() => null);
          if (res2) btn.textContent = res2.following ? 'Following' : 'Follow';
        });
      });
    }, 350);
  };
}

// ===== SUGGESTIONS =====
async function loadSuggestions() {
  const el = document.getElementById('suggestions-list');
  try {
    const users = await UserAPI.suggestions();
    if (!users.length) { el.innerHTML = '<p style="color:var(--text-muted);font-size:.85rem;padding:4px 0">No suggestions right now.</p>'; return; }
    el.innerHTML = users.map(u => `
      <div class="user-item">
        <div style="cursor:pointer;display:flex;align-items:center;gap:10px;flex:1" data-username="${u.username}">
          ${avatarHtml(u, 'avatar-sm')}
          <div class="user-item-info">
            <div class="name">${esc(u.name)}</div>
            <div class="username">@${esc(u.username)}</div>
          </div>
        </div>
        <button class="btn btn-ghost btn-sm follow-sugg" data-user-id="${u._id}">Follow</button>
      </div>`).join('');

    el.querySelectorAll('[data-username]').forEach(item => {
      item.onclick = () => navigateTo('profile', item.dataset.username);
    });
    el.querySelectorAll('.follow-sugg').forEach(btn => {
      btn.onclick = async () => {
        const res = await UserAPI.follow(btn.dataset.userId).catch(() => null);
        if (res) btn.textContent = res.following ? 'Following' : 'Follow';
      };
    });
  } catch {}
}

// ===== MOBILE MENU =====
function initMobileMenu() {
  document.getElementById('mobile-menu-btn').onclick = () => {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('mobile-overlay').classList.remove('hidden');
  };
  document.getElementById('mobile-overlay').onclick = closeMobileMenu;
}
function closeMobileMenu() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('mobile-overlay').classList.add('hidden');
}
