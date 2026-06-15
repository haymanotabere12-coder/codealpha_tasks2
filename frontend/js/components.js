// ===== AVATAR HELPER =====
function avatarHtml(user, cls = 'avatar-sm') {
  if (user && user.avatar) {
    return `<img src="${user.avatar}" class="avatar ${cls}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
            <div class="avatar-placeholder ${cls}" style="display:none">${(user.name||'U')[0].toUpperCase()}</div>`;
  }
  const letter = user ? (user.name||'U')[0].toUpperCase() : 'U';
  return `<div class="avatar-placeholder ${cls}">${letter}</div>`;
}

// ===== TIME HELPER =====
function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date)) / 1000);
  if (s < 60)   return 'just now';
  if (s < 3600) return `${Math.floor(s/60)}m`;
  if (s < 86400)return `${Math.floor(s/3600)}h`;
  if (s < 604800)return `${Math.floor(s/86400)}d`;
  return new Date(date).toLocaleDateString();
}

// ===== POST CARD =====
function renderPostCard(post, currentUserId) {
  const isOwner = String(post.user._id) === String(currentUserId);
  const liked   = post.likes.some(l => String(l._id||l) === String(currentUserId));
  const saved   = post.saves && post.saves.some(s => String(s._id||s) === String(currentUserId));

  return `
  <div class="post-card" data-post-id="${post._id}">
    <div class="post-header">
      <div class="post-avatar" style="cursor:pointer" data-username="${post.user.username}">
        ${avatarHtml(post.user, 'avatar-sm')}
      </div>
      <div class="post-header-info">
        <div class="name" style="cursor:pointer" data-username="${post.user.username}">${esc(post.user.name)}</div>
        <div class="meta">@${esc(post.user.username)} · ${timeAgo(post.createdAt)}</div>
      </div>
      ${isOwner ? `
      <div class="post-menu">
        <button class="icon-btn post-menu-btn" data-post-id="${post._id}"><i class="fa-solid fa-ellipsis"></i></button>
        <div class="dropdown hidden" id="menu-${post._id}">
          <div class="dropdown-item danger delete-post-btn" data-post-id="${post._id}">
            <i class="fa-solid fa-trash"></i> Delete Post
          </div>
        </div>
      </div>` : ''}
    </div>
    ${post.text ? `<div class="post-text">${esc(post.text)}</div>` : ''}
    ${post.image ? `<div class="post-image"><img src="${post.image}" loading="lazy"></div>` : ''}
    <div class="post-actions">
      <button class="action-btn like-btn ${liked?'liked':''}" data-post-id="${post._id}">
        <i class="fa-${liked?'solid':'regular'} fa-heart"></i>
        <span class="like-count">${post.likes.length}</span>
      </button>
      <button class="action-btn comment-toggle-btn" data-post-id="${post._id}">
        <i class="fa-regular fa-comment"></i>
        <span>${post.comments.length}</span>
      </button>
      <button class="action-btn save-btn ${saved?'saved':''}" data-post-id="${post._id}">
        <i class="fa-${saved?'solid':'regular'} fa-bookmark"></i>
      </button>
    </div>
    <div class="comments-section hidden" id="comments-${post._id}">
      ${renderComments(post.comments, currentUserId, post._id)}
      <div class="comment-input-row">
        ${avatarHtml(getUser(), 'avatar-xs')}
        <input type="text" placeholder="Write a comment…" class="comment-input" data-post-id="${post._id}">
        <button class="btn btn-primary btn-sm submit-comment-btn" data-post-id="${post._id}">Post</button>
      </div>
    </div>
  </div>`;
}

function renderComments(comments, currentUserId, postId) {
  if (!comments.length) return '<p style="color:var(--text-muted);font-size:.85rem;padding:4px 0">No comments yet.</p>';
  return comments.map(c => {
    const isOwn = String(c.user._id||c.user) === String(currentUserId);
    return `
    <div class="comment-item">
      ${avatarHtml(c.user, 'avatar-xs')}
      <div class="comment-body">
        <div class="author">${esc(c.user.name||'User')}</div>
        <div class="text">${esc(c.text)}</div>
        <div class="time">${timeAgo(c.createdAt)} ${isOwn?`<button class="action-btn del-comment-btn" style="padding:0 6px;font-size:.7rem" data-post-id="${postId}" data-comment-id="${c._id}"><i class="fa-solid fa-trash"></i></button>`:''}</div>
      </div>
    </div>`;
  }).join('');
}

// ===== USER ITEM =====
function renderUserItem(user, extra = '') {
  return `
  <div class="user-item" data-username="${user.username}">
    ${avatarHtml(user, 'avatar-sm')}
    <div class="user-item-info">
      <div class="name">${esc(user.name)}</div>
      <div class="username">@${esc(user.username)}</div>
    </div>
    ${extra}
  </div>`;
}

// ===== NOTIFICATION ITEM =====
function renderNotifItem(n) {
  const icons = { like: 'fa-heart', comment: 'fa-comment', follow: 'fa-user-plus', mention: 'fa-at' };
  return `
  <div class="notif-item ${n.read?'':'unread'}" data-notif-id="${n._id}">
    <div class="notif-icon ${n.type}">
      <i class="fa-solid ${icons[n.type]||'fa-bell'}"></i>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex:1">
      ${avatarHtml(n.sender, 'avatar-xs')}
      <div class="notif-body">
        <div class="msg">${esc(n.message)}</div>
        <div class="time">${timeAgo(n.createdAt)}</div>
      </div>
    </div>
    ${!n.read ? '<div class="notif-dot"></div>' : ''}
  </div>`;
}

// ===== PROFILE PAGE =====
function renderProfilePage(data, currentUserId) {
  const { user, posts } = data;
  const isMe = String(user._id) === String(currentUserId);
  const isFollowing = user.followers.some(f => String(f._id||f) === String(currentUserId));

  return `
  <div class="profile-header">
    <div class="profile-cover"></div>
    <div class="profile-avatar-wrap">
      ${avatarHtml(user, 'avatar-xl')}
      <div>
        ${isMe
          ? `<button class="btn btn-ghost btn-sm" id="open-edit-profile">Edit Profile</button>`
          : `<button class="btn ${isFollowing?'btn-ghost':'btn-primary'} btn-sm follow-btn" data-user-id="${user._id}">
              ${isFollowing ? 'Following' : 'Follow'}
             </button>`}
      </div>
    </div>
    <div class="profile-info">
      <div class="name">${esc(user.name)}</div>
      <div class="username">@${esc(user.username)}</div>
      ${user.bio ? `<div class="bio">${esc(user.bio)}</div>` : ''}
      ${user.website ? `<div class="website"><a href="${esc(user.website)}" target="_blank" rel="noopener">${esc(user.website)}</a></div>` : ''}
      <div class="profile-stats">
        <div class="stat-item"><div class="count">${posts.length}</div><div class="label">Posts</div></div>
        <div class="stat-item"><div class="count">${user.followers.length}</div><div class="label">Followers</div></div>
        <div class="stat-item"><div class="count">${user.following.length}</div><div class="label">Following</div></div>
      </div>
    </div>
  </div>
  <div class="posts-list" id="profile-posts">
    ${posts.length
      ? posts.map(p => renderPostCard(p, currentUserId)).join('')
      : `<div class="empty-state"><i class="fa-regular fa-image"></i><p>No posts yet</p></div>`}
  </div>`;
}

// ===== ESCAPE HTML =====
function esc(str) {
  const d = document.createElement('div');
  d.textContent = str || '';
  return d.innerHTML;
}
