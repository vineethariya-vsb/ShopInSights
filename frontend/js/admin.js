// Admin portal: overview, files (download → clean → re-upload/deliver), companies, requirements, reviews, settings.
const Admin = (() => {
  const { esc, fmtSize, fmtDate, badge, stars, toast, modal, closeModal, guard, exportButtons, loading } = UI;
  const state = { files: [], companies: [] };
  let refresh = () => {};

  const menu = [
    ['overview', '📊', 'Overview'],
    ['files', '📁', 'Manage Files'],
    ['companies', '🏢', 'Companies'],
    ['requirements', '📋', 'Requirements'],
    ['reviews', '⭐', 'Reviews'],
    ['settings', '⚙️', 'Settings'],
  ];

  const statusBar = (files) => {
    const order = [['pending', '#f59e0b'], ['processing', '#3b82f6'], ['completed', '#10b981'], ['reviewed', '#8b5cf6']];
    const total = files.length || 1;
    return `
      <div style="display:flex;height:16px;border-radius:10px;overflow:hidden;background:#e2e8f0;margin:12px 0;">
        ${order.map(([s, c]) => `<div title="${s}" style="width:${(files.filter((f) => f.status === s).length / total) * 100}%;background:${c}"></div>`).join('')}
      </div>
      <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px;color:var(--gray);">
        ${order.map(([s, c]) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c};margin-right:6px"></span>${s} (${files.filter((f) => f.status === s).length})</span>`).join('')}
      </div>`;
  };

  const fileActions = (f) => `
    <button class="btn-small btn-info" data-action="dl-original" data-id="${f.id}">⬇ Original</button>
    <button class="btn-small btn-success" data-action="deliver" data-id="${f.id}">⬆ ${f.cleanedId ? 'Re-deliver' : 'Deliver cleaned'}</button>
    ${f.cleanedId ? `<button class="btn-small btn-info" data-action="dl-cleaned" data-id="${f.id}">⬇ Cleaned</button>` : ''}
    <button class="btn-small btn-primary" data-action="edit-file" data-id="${f.id}">Edit</button>
    <button class="btn-small btn-danger" data-action="delete-file" data-id="${f.id}">Delete</button>`;

  async function render(section, el) {
    loading(el);
    try {
      switch (section) {
        case 'overview': return await overview(el);
        case 'files': return await files(el);
        case 'companies': return await companies(el);
        case 'requirements': return await requirements(el);
        case 'reviews': return await reviews(el);
        case 'settings': return settings(el);
      }
    } catch (e) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><h4>Could not load this page</h4><p>${esc(e.message)}</p></div>`;
    }
  }

  async function overview(el) {
    const [s, fl] = await Promise.all([Api.get('/stats'), Api.get('/files')]);
    state.files = fl;
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">📊 Admin Dashboard</h2>
        <div class="toolbar">${exportButtons('files')}</div></div>
      <div class="stats-grid">
        <div class="stat-card blue"><h4>Total Companies</h4><div class="number">${s.totalCompanies}</div><span class="stat-icon">🏢</span></div>
        <div class="stat-card green"><h4>Total Files</h4><div class="number">${s.totalFiles}</div><span class="stat-icon">📁</span></div>
        <div class="stat-card purple"><h4>Pending Work</h4><div class="number">${s.inProgress}</div><span class="stat-icon">⏳</span></div>
      </div>
      <div class="stats-grid" style="grid-template-columns:1fr 1fr;">
        <div class="stat-card orange"><h4>Completed Files</h4><div class="number">${s.completed}</div><span class="stat-icon">✅</span></div>
        <div class="stat-card pink"><h4>Average Rating</h4><div class="number">${s.avgRating ?? 'N/A'}</div><span class="stat-icon">⭐</span></div>
      </div>
      <h3 style="margin:10px 0 0;color:var(--dark);">Files by status</h3>
      ${statusBar(fl)}
      <h3 style="margin:25px 0 15px;color:var(--dark);">Needs attention</h3>
      ${tableOrEmpty(fl.filter((f) => f.status === 'pending' || f.status === 'processing').slice(0, 6), 'Nothing waiting — all caught up! 🎉')}`;
  }

  function tableOrEmpty(list, emptyMsg) {
    if (!list.length) return `<div class="empty-state"><div class="empty-icon">📭</div><h4>${esc(emptyMsg)}</h4></div>`;
    return `<div class="data-table-wrapper table-scroll"><table class="data-table">
      <thead><tr><th>File</th><th>Company</th><th>Status</th><th>Uploaded</th><th>Actions</th></tr></thead>
      <tbody>${list.map((f) => `<tr>
        <td><strong>${esc(f.name)}</strong></td><td>${esc(f.companyName)}</td><td>${badge(f.status)}</td><td>${fmtDate(f.uploadedAt)}</td>
        <td class="actions-cell">${fileActions(f)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  async function files(el) {
    state.files = await Api.get('/files');
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">📁 Manage Files</h2>
        <div class="toolbar">
          <input class="plain-input" style="width:220px;padding:10px 14px" placeholder="Search files or companies…" data-filter="filesTable">
          ${exportButtons('files')}
        </div></div>
      ${state.files.length ? `<div class="data-table-wrapper table-scroll"><table class="data-table" id="filesTable">
        <thead><tr><th>ID</th><th>File</th><th>Company</th><th>Size</th><th>Status</th><th>Cleaned</th><th>Actions</th></tr></thead>
        <tbody>${state.files.map((f) => `<tr>
          <td>${f.id}</td>
          <td><strong>${esc(f.name)}</strong>${f.requirements ? `<div class="muted" style="max-width:260px;">${esc(f.requirements.slice(0, 90))}${f.requirements.length > 90 ? '…' : ''}</div>` : ''}</td>
          <td>${esc(f.companyName)}</td><td>${fmtSize(f.sizeBytes)}</td><td>${badge(f.status)}</td>
          <td>${f.cleanedId ? `<span class="file-pill">✓ Delivered</span><div class="muted">${fmtDate(f.deliveredAt)}</div>` : '<span class="muted">Not yet</span>'}</td>
          <td class="actions-cell">${fileActions(f)}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty-state"><div class="empty-icon">📂</div><h4>No files yet</h4><p>Files uploaded by companies will appear here.</p></div>'}`;
  }

  async function companies(el) {
    state.companies = await Api.get('/companies');
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">🏢 Companies</h2>
        <div class="toolbar">${exportButtons('companies')}<button class="btn-submit" style="margin:0" data-action="add-company">+ Add Company</button></div></div>
      ${state.companies.length ? `<div class="company-cards">${state.companies.map((c) => `
        <div class="company-card">
          <div class="company-avatar">${esc(c.name.charAt(0).toUpperCase())}</div>
          <h4>${esc(c.name)}</h4><p class="company-email">${esc(c.email)}</p>
          <p style="font-size:13px;color:var(--gray);margin-bottom:10px;">Contact: ${esc(c.contact)}</p>
          <div class="company-stats">
            <div><div class="stat-label">Files</div><div class="stat-value">${c.files}</div></div>
            <div><div class="stat-label">Status</div><div class="stat-value" style="color:${c.status === 'active' ? '#10b981' : '#f43f5e'};text-transform:capitalize;">${esc(c.status)}</div></div>
          </div>
          <div style="margin-top:15px;display:flex;gap:8px;">
            <button class="btn-small btn-primary" data-action="edit-company" data-id="${c.id}">Edit</button>
            <button class="btn-small btn-danger" data-action="delete-company" data-id="${c.id}">Delete</button>
          </div>
        </div>`).join('')}</div>`
        : '<div class="empty-state"><div class="empty-icon">🏢</div><h4>No companies yet</h4></div>'}`;
  }

  async function requirements(el) {
    const list = await Api.get('/requirements');
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">📋 All Requirements</h2><div class="toolbar">${exportButtons('requirements')}</div></div>
      ${list.length ? list.map((r) => `
        <div class="requirement-item"><div class="req-icon">📋</div>
          <div style="flex:1;"><h5>${esc(r.title)}</h5><p>${esc(r.description)}</p>
            <div style="display:flex;gap:15px;margin-top:8px;font-size:12px;color:var(--gray);flex-wrap:wrap;align-items:center;">
              <span>📁 ${esc(r.fileName)}</span><span>🏢 ${esc(r.companyName)}</span><span>📅 ${fmtDate(r.createdAt)}</span>${badge(r.status)}
            </div></div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${r.status === 'pending' ? `<button class="btn-small btn-warning" data-action="req-status" data-id="${r.id}" data-status="in_progress">Start</button>` : ''}
            ${r.status !== 'completed' ? `<button class="btn-small btn-success" data-action="req-status" data-id="${r.id}" data-status="completed">Mark Complete</button>` : ''}
          </div></div>`).join('')
        : '<div class="empty-state"><div class="empty-icon">📋</div><h4>No requirements yet</h4></div>'}`;
  }

  async function reviews(el) {
    const list = await Api.get('/reviews');
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">⭐ Company Reviews</h2><div class="toolbar">${exportButtons('reviews')}</div></div>
      ${list.length ? list.map((r) => `
        <div class="requirement-item"><div class="req-icon" style="background:linear-gradient(135deg,#fbbf24,#f59e0b);">⭐</div>
          <div style="flex:1;"><h5>${esc(r.companyName)} <span class="muted">· ${esc(r.fileName)}</span></h5>
            <div class="rating-stars">${stars(r.rating)}</div>
            ${r.comment ? `<p style="margin-top:5px;">"${esc(r.comment)}"</p>` : ''}
            <div class="req-date">📅 ${fmtDate(r.createdAt)}</div></div></div>`).join('')
        : '<div class="empty-state"><div class="empty-icon">⭐</div><h4>No reviews yet</h4><p>Reviews from companies will appear here.</p></div>'}`;
  }

  function settings(el) {
    el.innerHTML = `
      <h2 class="section-title">⚙️ Settings</h2>
      <h3 style="color:var(--dark);margin-bottom:15px;">Change password</h3>
      <form data-form="change-password" style="max-width:420px;">
        <div class="form-group"><label>Current password</label><input class="plain-input" type="password" name="currentPassword" autocomplete="current-password" required></div>
        <div class="form-group" style="margin-top:15px;"><label>New password (min 8 characters)</label><input class="plain-input" type="password" name="newPassword" minlength="8" autocomplete="new-password" required></div>
        <button class="btn-submit" type="submit">Update password</button>
      </form>`;
  }

  // ---------- modals ----------
  const companyForm = (c) => `
    <div class="form-group"><label>Company Name</label><input class="plain-input" name="name" value="${esc(c?.name || '')}" required></div>
    <div class="form-group" style="margin-top:14px"><label>Email (also the login)</label><input class="plain-input" type="email" name="email" value="${esc(c?.email || '')}" required></div>
    <div class="form-group" style="margin-top:14px"><label>Contact Person</label><input class="plain-input" name="contact" value="${esc(c?.contact || '')}" required></div>
    ${c ? `<div class="form-group" style="margin-top:14px"><label>Status</label>
      <select class="plain-input" name="status"><option value="active" ${c.status === 'active' ? 'selected' : ''}>Active</option><option value="inactive" ${c.status === 'inactive' ? 'selected' : ''}>Inactive</option></select></div>` : ''}
    <div class="form-group" style="margin-top:14px"><label>${c ? 'New password (leave blank to keep)' : 'Starting password (min 8 characters)'}</label>
      <input class="plain-input" type="password" name="password" minlength="8" autocomplete="new-password" ${c ? '' : 'required'}></div>`;

  const actions = {
    'dl-original': (b) => guard(b, () => Api.download(`/files/${b.dataset.id}/download`)),
    'dl-cleaned': (b) => guard(b, () => Api.download(`/files/${b.dataset.id}/cleaned`)),

    deliver(b) {
      const f = state.files.find((x) => x.id === Number(b.dataset.id));
      if (!f) return;
      modal(`
        <h3>⬆ Deliver cleaned file</h3>
        <p class="muted" style="font-size:14px;margin-bottom:14px;">For <strong>${esc(f.companyName)}</strong> · original: <strong>${esc(f.name)}</strong></p>
        ${f.requirements ? `<div class="cleaned-box" style="background:#f8fafc;border-color:#e2e8f0;color:var(--dark);margin:0 0 16px;"><strong>Their requirements:</strong><br>${esc(f.requirements)}</div>` : ''}
        ${f.cleanedId ? `<p class="muted" style="margin-bottom:12px;">A cleaned file (${esc(f.cleanedName)}) was already delivered. The new upload will replace it for the company.</p>` : ''}
        <form data-form="deliver" data-id="${f.id}">
          <div class="form-group"><label>Cleaned file</label><input class="plain-input" type="file" name="file" required></div>
          <div class="form-group" style="margin-top:14px"><label>Notes for the company (optional)</label><textarea name="notes" placeholder="What was changed? Any issues found?"></textarea></div>
          <div class="modal-actions"><button class="btn-submit" type="submit" style="flex:1">Deliver to company</button><button class="btn-cancel" type="button" data-action="close-modal">Cancel</button></div>
          <div class="form-error"></div>
        </form>`);
    },

    'edit-file'(b) {
      const f = state.files.find((x) => x.id === Number(b.dataset.id));
      if (!f) return;
      modal(`
        <h3>Edit File</h3>
        <form data-form="edit-file" data-id="${f.id}">
          <div class="form-group"><label>File name</label><input class="plain-input" name="name" value="${esc(f.name)}" required></div>
          <div class="form-group" style="margin-top:14px"><label>Status</label>
            <select class="plain-input" name="status">${['pending', 'processing', 'completed', 'reviewed'].map((s) => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
          <div class="modal-actions"><button class="btn-submit" type="submit" style="flex:1">Save</button><button class="btn-cancel" type="button" data-action="close-modal">Cancel</button></div>
        </form>`);
    },

    'delete-file'(b) {
      if (!confirm('Delete this file and its cleaned version permanently?')) return;
      guard(b, async () => { await Api.del(`/files/${b.dataset.id}`); toast('success', 'File deleted', 'The file was removed.'); refresh(); });
    },

    'add-company'() {
      modal(`<h3>Add New Company</h3><form data-form="company">${companyForm()}
        <div class="modal-actions"><button class="btn-submit" type="submit" style="flex:1">Add Company</button><button class="btn-cancel" type="button" data-action="close-modal">Cancel</button></div></form>`);
    },
    'edit-company'(b) {
      const c = state.companies.find((x) => x.id === Number(b.dataset.id));
      if (!c) return;
      modal(`<h3>Edit Company</h3><form data-form="company" data-id="${c.id}">${companyForm(c)}
        <div class="modal-actions"><button class="btn-submit" type="submit" style="flex:1">Save</button><button class="btn-cancel" type="button" data-action="close-modal">Cancel</button></div></form>`);
    },
    'delete-company'(b) {
      if (!confirm('Delete this company? Its login, files and reviews will be removed too.')) return;
      guard(b, async () => { await Api.del(`/companies/${b.dataset.id}`); toast('success', 'Company deleted', 'Company and its data were removed.'); refresh(); });
    },

    'req-status'(b) {
      guard(b, async () => { await Api.put(`/requirements/${b.dataset.id}/status`, { status: b.dataset.status }); toast('success', 'Updated', 'Requirement status changed.'); refresh(); });
    },
  };

  const forms = {
    async deliver(form) {
      const btn = form.querySelector('[type=submit]');
      await guard(btn, async () => {
        await Api.upload(`/files/${form.dataset.id}/deliver`, new FormData(form));
        closeModal();
        toast('success', 'Delivered', 'The cleaned file is now available to the company.');
        refresh();
      });
    },
    async 'edit-file'(form) {
      await guard(form.querySelector('[type=submit]'), async () => {
        await Api.put(`/files/${form.dataset.id}`, { name: form.elements.name.value.trim(), status: form.elements.status.value });
        closeModal(); toast('success', 'Saved', 'File updated.'); refresh();
      });
    },
    async company(form) {
      const body = { name: form.elements.name.value.trim(), email: form.elements.email.value.trim(), contact: form.elements.contact.value.trim(), password: form.elements.password.value };
      await guard(form.querySelector('[type=submit]'), async () => {
        if (form.dataset.id) { body.status = form.elements.status.value; await Api.put(`/companies/${form.dataset.id}`, body); }
        else await Api.post('/companies', body);
        closeModal(); toast('success', 'Saved', 'Company saved.'); refresh();
      });
    },
    async 'change-password'(form) {
      await guard(form.querySelector('[type=submit]'), async () => {
        await Api.post('/auth/change-password', { currentPassword: form.elements.currentPassword.value, newPassword: form.elements.newPassword.value });
        form.reset(); toast('success', 'Password updated', 'Use the new password next time you sign in.');
      });
    },
  };

  return { menu, render, actions, forms, setRefresh: (fn) => { refresh = fn; } };
})();
