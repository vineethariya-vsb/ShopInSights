// Company portal: overview, my files (download cleaned results, rate), upload, requirements, reviews.
const Company = (() => {
  const { esc, fmtSize, fmtDate, badge, stars, toast, modal, closeModal, guard, exportButtons, loading } = UI;
  const state = { files: [] };
  let picked = [];
  let refresh = () => {};

  const menu = [
    ['overview', '📊', 'Overview'],
    ['myFiles', '📁', 'My Files'],
    ['upload', '📤', 'Upload Files'],
    ['myRequirements', '📋', 'Requirements'],
    ['myReviews', '⭐', 'Reviews'],
  ];

  const rowActions = (f) => `
    <button class="btn-small btn-info" data-action="dl-original" data-id="${f.id}">⬇ Original</button>
    ${f.cleanedId ? `<button class="btn-small btn-success" data-action="dl-cleaned" data-id="${f.id}">⬇ Cleaned file</button>` : ''}
    ${f.cleanedId ? `<button class="btn-small btn-warning" data-action="rate" data-id="${f.id}">${f.status === 'reviewed' ? 'Update rating' : 'Rate'}</button>` : ''}
    <button class="btn-small btn-primary" data-action="view-req" data-id="${f.id}">Details</button>`;

  async function render(section, el) {
    loading(el);
    try {
      switch (section) {
        case 'overview': return await overview(el);
        case 'myFiles': return await myFiles(el);
        case 'upload': return upload(el);
        case 'myRequirements': return await requirements(el);
        case 'myReviews': return await reviews(el);
      }
    } catch (e) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><h4>Could not load this page</h4><p>${esc(e.message)}</p></div>`;
    }
  }

  async function overview(el) {
    const [s, fl] = await Promise.all([Api.get('/stats'), Api.get('/files')]);
    state.files = fl;
    const ready = fl.filter((f) => f.cleanedId);
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">📊 Company Dashboard</h2><div class="toolbar">${exportButtons('files')}</div></div>
      <div class="stats-grid">
        <div class="stat-card blue"><h4>Your Files</h4><div class="number">${s.totalFiles}</div><span class="stat-icon">📁</span></div>
        <div class="stat-card green"><h4>Completed</h4><div class="number">${s.completed}</div><span class="stat-icon">✅</span></div>
        <div class="stat-card purple"><h4>In Progress</h4><div class="number">${s.inProgress}</div><span class="stat-icon">⏳</span></div>
      </div>
      ${ready.length ? `<div class="cleaned-box">🎉 <strong>${ready.length} cleaned file${ready.length > 1 ? 's are' : ' is'} ready to download</strong> — open <em>My Files</em> to get ${ready.length > 1 ? 'them' : 'it'}.</div>` : ''}
      <h3 style="margin:25px 0 15px;color:var(--dark);">Your recent files</h3>
      ${filesTable(fl.slice(0, 5))}`;
  }

  function filesTable(list) {
    if (!list.length) return '<div class="empty-state"><div class="empty-icon">📂</div><h4>No files yet</h4><p>Upload your first messy file to get started.</p></div>';
    return `<div class="data-table-wrapper table-scroll"><table class="data-table" id="filesTable">
      <thead><tr><th>File</th><th>Size</th><th>Status</th><th>Uploaded</th><th>Cleaned version</th><th>Actions</th></tr></thead>
      <tbody>${list.map((f) => `<tr>
        <td><strong>${esc(f.name)}</strong></td><td>${fmtSize(f.sizeBytes)}</td><td>${badge(f.status)}</td><td>${fmtDate(f.uploadedAt)}</td>
        <td>${f.cleanedId ? `<span class="file-pill">✓ Ready</span><div class="muted">${fmtDate(f.deliveredAt)}</div>` : '<span class="muted">In the queue…</span>'}</td>
        <td class="actions-cell">${rowActions(f)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  async function myFiles(el) {
    state.files = await Api.get('/files');
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">📁 My Files</h2>
        <div class="toolbar"><input class="plain-input" style="width:220px;padding:10px 14px" placeholder="Search files…" data-filter="filesTable">${exportButtons('files')}
        <button class="btn-submit" style="margin:0" data-action="go-upload">+ Upload</button></div></div>
      ${filesTable(state.files)}`;
  }

  function upload(el) {
    picked = [];
    el.innerHTML = `
      <h2 class="section-title">📤 Upload Files</h2>
      <div class="file-upload-area" id="dropZone">
        <input type="file" id="fileInput" multiple accept=".csv,.xlsx,.xls,.txt,.json,.xml,.tsv,.zip">
        <div class="upload-icon">📤</div>
        <h4>Select Files to Upload</h4>
        <p>Drag &amp; drop files here or click to browse</p>
        <p style="font-size:12px;margin-top:10px;color:#94a3b8;">Supported: .csv, .xlsx, .xls, .txt, .json, .xml, .tsv, .zip · up to 10 files</p>
      </div>
      <div class="picked-files" id="pickedFiles"></div>
      <form data-form="upload">
        <div class="form-group"><label>Requirements / Instructions</label>
          <textarea name="requirements" placeholder="Tell us what you need done with these files (e.g. remove duplicates, standardise dates)…"></textarea></div>
        <button class="btn-submit" type="submit">Submit Files for Cleaning</button>
        <div class="form-error"></div>
      </form>`;

    const zone = el.querySelector('#dropZone');
    const input = el.querySelector('#fileInput');
    zone.addEventListener('click', (e) => { if (e.target !== input) input.click(); });
    input.addEventListener('change', () => { addPicked(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove('dragover'); }));
    zone.addEventListener('drop', (e) => addPicked(e.dataTransfer.files));
  }

  function addPicked(fileList) {
    for (const f of fileList) {
      if (picked.length >= 10) { toast('info', 'Limit reached', 'You can upload up to 10 files at a time.'); break; }
      if (!picked.some((p) => p.name === f.name && p.size === f.size)) picked.push(f);
    }
    drawPicked();
  }
  function drawPicked() {
    const box = document.getElementById('pickedFiles');
    if (!box) return;
    box.innerHTML = picked.map((f, i) => `<div class="picked"><span>📄 ${esc(f.name)} <span class="muted">(${fmtSize(f.size)})</span></span>
      <button type="button" class="btn-small btn-danger" data-action="unpick" data-i="${i}">Remove</button></div>`).join('');
  }

  async function requirements(el) {
    const list = await Api.get('/requirements');
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">📋 My Requirements</h2><div class="toolbar">${exportButtons('requirements')}</div></div>
      ${list.length ? list.map((r) => `
        <div class="requirement-item"><div class="req-icon">📋</div>
          <div style="flex:1;"><h5>${esc(r.title)}</h5><p>${esc(r.description)}</p>
            <div style="display:flex;gap:15px;margin-top:8px;font-size:12px;color:var(--gray);flex-wrap:wrap;align-items:center;">
              <span>📁 ${esc(r.fileName)}</span><span>📅 ${fmtDate(r.createdAt)}</span>${badge(r.status)}</div></div></div>`).join('')
        : '<div class="empty-state"><div class="empty-icon">📋</div><h4>No requirements yet</h4><p>Upload files with requirements to get started.</p></div>'}`;
  }

  async function reviews(el) {
    const list = await Api.get('/reviews');
    el.innerHTML = `
      <div class="page-head"><h2 class="section-title">⭐ My Reviews</h2><div class="toolbar">${exportButtons('reviews')}</div></div>
      ${list.length ? list.map((r) => `
        <div class="requirement-item"><div class="req-icon" style="background:linear-gradient(135deg,#fbbf24,#f59e0b);">⭐</div>
          <div style="flex:1;"><h5>${esc(r.fileName)}</h5><div class="rating-stars">${stars(r.rating)}</div>
            ${r.comment ? `<p style="margin-top:5px;">"${esc(r.comment)}"</p>` : ''}<div class="req-date">📅 ${fmtDate(r.createdAt)}</div></div></div>`).join('')
        : '<div class="empty-state"><div class="empty-icon">⭐</div><h4>No reviews yet</h4><p>Once a cleaned file is delivered, you can rate the work from My Files.</p></div>'}`;
  }

  const actions = {
    'dl-original': (b) => guard(b, () => Api.download(`/files/${b.dataset.id}/download`)),
    'dl-cleaned': (b) => guard(b, () => Api.download(`/files/${b.dataset.id}/cleaned`)),
    'go-upload': () => document.querySelector('[data-section="upload"]').click(),
    unpick(b) { picked.splice(Number(b.dataset.i), 1); drawPicked(); },

    'view-req'(b) {
      const f = state.files.find((x) => x.id === Number(b.dataset.id));
      if (!f) return;
      modal(`
        <h3>📋 File details</h3>
        <p style="font-size:14px;color:var(--gray);">File: <strong>${esc(f.name)}</strong></p>
        <p style="font-size:14px;color:var(--gray);margin:6px 0 14px;">Status: ${badge(f.status)}</p>
        <div style="background:#f8fafc;padding:18px;border-radius:14px;font-size:15px;line-height:1.7;">${esc(f.requirements || 'No requirements were provided.')}</div>
        ${f.cleanedId ? `<div class="cleaned-box"><strong>✓ Cleaned file delivered</strong> on ${fmtDate(f.deliveredAt)}<br>${esc(f.cleanedName)} (${fmtSize(f.cleanedSize)})
          ${f.cleanedNotes ? `<br><br><strong>Notes from our analyst:</strong><br>${esc(f.cleanedNotes)}` : ''}</div>` : ''}
        <button class="btn-submit" style="width:100%;margin-top:15px;" data-action="close-modal">Close</button>`);
    },

    rate(b) {
      modal(`
        <h3>⭐ Rate Our Work</h3>
        <p style="color:var(--gray);margin-bottom:10px;font-size:14px;">How satisfied are you with the cleaning results?</p>
        <form data-form="review" data-id="${b.dataset.id}">
          <div class="rating-input" id="ratingInput">${[1, 2, 3, 4, 5].map((n) => `<span data-action="set-rating" data-n="${n}">★</span>`).join('')}</div>
          <input type="hidden" name="rating" value="0">
          <div class="form-group"><label>Your feedback (optional)</label><textarea name="comment" placeholder="Tell us about the quality of work…"></textarea></div>
          <div class="modal-actions"><button class="btn-submit" type="submit" style="flex:1">Submit Review</button><button class="btn-cancel" type="button" data-action="close-modal">Cancel</button></div>
        </form>`);
    },
    'set-rating'(s) {
      const n = Number(s.dataset.n);
      s.closest('form').elements.rating.value = n;
      document.querySelectorAll('#ratingInput span').forEach((x, i) => x.classList.toggle('active', i < n));
    },
  };

  const forms = {
    async upload(form) {
      const err = form.querySelector('.form-error');
      err.textContent = '';
      if (!picked.length) { err.textContent = 'Please choose at least one file first.'; return; }
      const fd = new FormData();
      picked.forEach((f) => fd.append('files', f));
      fd.append('requirements', form.elements.requirements.value.trim());
      await guard(form.querySelector('[type=submit]'), async () => {
        await Api.upload('/files', fd);
        picked = [];
        toast('success', 'Files submitted', "We'll notify you here as soon as the cleaned version is ready.");
        document.querySelector('[data-section="myFiles"]').click();
      });
    },
    async review(form) {
      const rating = Number(form.elements.rating.value);
      if (!rating) { toast('error', 'Rating required', 'Please select a star rating.'); return; }
      await guard(form.querySelector('[type=submit]'), async () => {
        await Api.post('/reviews', { fileId: Number(form.dataset.id), rating, comment: form.elements.comment.value });
        closeModal();
        toast('success', 'Thank you!', 'Your review has been submitted.');
        refresh();
      });
    },
  };

  return { menu, render, actions, forms, setRefresh: (fn) => { refresh = fn; } };
})();
