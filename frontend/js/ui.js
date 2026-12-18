// Shared UI helpers: escaping, formatting, toast, modal, export buttons.
const UI = (() => {
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const fmtSize = (b) => {
    b = Number(b) || 0;
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  };
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const badge = (status) => {
    const cls = { in_progress: 'processing' }[status] || status;
    return `<span class="status-badge ${esc(cls)}">${esc(String(status).replace('_', ' '))}</span>`;
  };

  let toastTimer;
  function toast(type, title, message) {
    const el = document.getElementById('toast');
    el.className = 'toast ' + type;
    el.querySelector('.toast-icon').textContent = { success: '✓', error: '✕', info: 'ℹ' }[type] || '✓';
    document.getElementById('toastTitle').textContent = title;
    document.getElementById('toastMessage').textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3800);
  }

  const overlay = () => document.getElementById('modalOverlay');
  function modal(html) {
    document.getElementById('modalContent').innerHTML = html;
    overlay().classList.add('active');
  }
  function closeModal() { overlay().classList.remove('active'); }

  // Wrap an async action: disables the button, shows errors as toasts
  async function guard(btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); }
    catch (e) { toast('error', 'Something went wrong', e.message); }
    finally { if (btn) btn.disabled = false; }
  }

  // "Export CSV / Export Excel" buttons for a dataset
  const exportButtons = (dataset) => `
    <button class="btn-export" data-export="${esc(dataset)}" data-format="csv" type="button">⬇ Export CSV</button>
    <button class="btn-export" data-export="${esc(dataset)}" data-format="xlsx" type="button">⬇ Export Excel</button>`;

  async function handleExport(btn) {
    await guard(btn, async () => {
      await Api.download(`/export/${btn.dataset.export}?format=${btn.dataset.format}`, `${btn.dataset.export}.${btn.dataset.format}`);
      toast('success', 'Export ready', 'Your file has been downloaded.');
    });
  }

  const loading = (el) => { el.innerHTML = '<div class="loading-block">Loading…</div>'; };

  document.addEventListener('DOMContentLoaded', () => {
    overlay().addEventListener('click', (e) => { if (e.target === overlay()) closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  });

  return { esc, fmtSize, fmtDate, stars, badge, toast, modal, closeModal, guard, exportButtons, handleExport, loading };
})();
