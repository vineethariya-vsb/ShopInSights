// Thin wrapper around fetch for the ShopInsights REST API.
const Api = (() => {
  const BASE = window.SHOPINSIGHTS_CONFIG.API_BASE;
  const KEY = 'shopinsights_token';

  const getToken = () => localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
  const setToken = (t, remember) => {
    clearToken();
    (remember ? localStorage : sessionStorage).setItem(KEY, t);
  };
  const clearToken = () => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); };

  let onUnauthorized = () => {};

  async function request(path, { method = 'GET', body, form } = {}) {
    const headers = {};
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

    let res;
    try {
      res = await fetch(BASE + path, { method, headers, body: payload });
    } catch {
      throw new Error('Cannot reach the server. Is the backend running?');
    }
    if (res.status === 401 && token && !path.startsWith('/auth/login')) onUnauthorized();
    return res;
  }

  async function json(path, opts) {
    const res = await request(path, opts);
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
    return data;
  }

  // Downloads a protected file (needs the auth header, so we can't use a plain link)
  async function download(path, fallbackName) {
    const res = await request(path);
    if (!res.ok) {
      let msg = `Download failed (${res.status})`;
      try { msg = (await res.json()).error || msg; } catch { /* not json */ }
      throw new Error(msg);
    }
    const cd = res.headers.get('Content-Disposition') || '';
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
    const name = m ? decodeURIComponent(m[1]) : fallbackName || 'download';
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return {
    getToken, setToken, clearToken,
    setUnauthorizedHandler: (fn) => { onUnauthorized = fn; },
    get: (p) => json(p),
    post: (p, body) => json(p, { method: 'POST', body }),
    put: (p, body) => json(p, { method: 'PUT', body }),
    del: (p) => json(p, { method: 'DELETE' }),
    upload: (p, form) => json(p, { method: 'POST', form }),
    download,
  };
})();
