// App shell: login/registration, session handling, navigation, event delegation.
(() => {
  const $ = (id) => document.getElementById(id);
  let user = null;
  let currentSection = 'overview';

  const portal = () => (user.role === 'admin' ? Admin : Company);

  // ---------- login screen ----------
  function showLoginForm(which) {
    document.querySelectorAll('.login-form').forEach((f) => f.classList.remove('active'));
    $(which).classList.add('active');
    document.querySelectorAll('.portal-toggle button').forEach((b) =>
      b.classList.toggle('active', (which === 'adminForm') === (b.dataset.portal === 'admin')));
  }

  document.querySelectorAll('.portal-toggle button').forEach((b) =>
    b.addEventListener('click', () => showLoginForm(b.dataset.portal === 'admin' ? 'adminForm' : 'companyForm')));
  $('showRegister').addEventListener('click', () => showLoginForm('registerForm'));
  $('showLogin').addEventListener('click', () => showLoginForm('companyForm'));

  async function login(form, role, emailEl, passEl, rememberEl, errEl) {
    errEl.textContent = '';
    const btn = form.querySelector('.btn-login');
    const label = btn.textContent;
    btn.innerHTML = '<span class="spinner"></span> Signing in...';
    btn.disabled = true;
    try {
      const data = await Api.post('/auth/login', { email: emailEl.value.trim(), password: passEl.value, role });
      Api.setToken(data.token, rememberEl.checked);
      form.reset();
      enter(data.user);
      UI.toast('success', 'Welcome!', 'You have been logged in successfully.');
    } catch (e) {
      errEl.textContent = e.message;
      UI.toast('error', 'Sign in failed', e.message);
    } finally {
      btn.textContent = label;
      btn.disabled = false;
    }
  }

  $('companyLoginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    login(e.target, 'company', $('companyEmail'), $('companyPassword'), $('companyRemember'), $('companyError'));
  });
  $('adminLoginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    login(e.target, 'admin', $('adminUsername'), $('adminPassword'), $('adminRemember'), $('adminError'));
  });

  $('companyRegisterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    $('registerError').textContent = '';
    await UI.guard(f.querySelector('.btn-login'), async () => {
      try {
        await Api.post('/auth/register', {
          companyName: $('regCompany').value.trim(), contact: $('regContact').value.trim(),
          email: $('regEmail').value.trim(), password: $('regPassword').value,
        });
        f.reset();
        showLoginForm('companyForm');
        UI.toast('success', 'Account created', 'You can sign in now.');
      } catch (err) { $('registerError').textContent = err.message; }
    });
  });

  // ---------- dashboard ----------
  const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  };

  function fillHero(u) {
    const chips = $('heroChips');
    chips.innerHTML = '';
    const chip = (tag, text, href) => {
      const el = document.createElement(tag);
      el.textContent = text;
      if (href) el.href = href;
      chips.appendChild(el);
    };
    if (u.role === 'admin') {
      $('heroKicker').textContent = 'Admin console';
      $('heroTitle').textContent = `${greeting()}, Vineeth`;
      $('heroText').textContent = 'Download new uploads, deliver cleaned files back to companies, and keep an eye on every project and rating.';
      chip('span', '📅 ' + new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }));
    } else {
      const first = (u.name || 'there').split(/[\s@]/)[0];
      $('heroKicker').textContent = 'Your data analyst';
      $('heroTitle').textContent = `${greeting()}, ${first}`;
      $('heroText').textContent = 'Upload your messy files and tell us what you need. Vineeth will clean them and send them back here, ready to download.';
      chip('a', '📞 +91 94894 59821', 'tel:9489459821');
      chip('a', '✉️ vineethariya09@gmail.com', 'mailto:vineethariya09@gmail.com');
    }
  }

  function enter(u) {
    user = u;
    $('loginSection').style.display = 'none';
    $('dashboard').classList.add('active');
    document.body.classList.add('in-app');
    Motion.toTop();
    Motion.loadDashVideo();

    const avatar = $('userAvatar');
    if (u.role === 'admin') {
      avatar.innerHTML = '<img src="assets/vineeth.jpg" alt="Vineeth Ariya J">';
      avatar.querySelector('img').onerror = () => { avatar.textContent = 'V'; };
      $('userName').textContent = 'Vineeth Ariya J';
      $('userRole').textContent = 'Founder & Data Analyst';
      $('topPortal').textContent = 'Admin console';
    } else {
      avatar.textContent = (u.name || '?').charAt(0).toUpperCase();
      $('userName').textContent = u.name;
      $('userRole').textContent = 'Company Account';
      $('topPortal').textContent = 'Company portal';
    }
    fillHero(u);

    portal().setRefresh(() => loadSection(currentSection));
    $('sidebarMenu').innerHTML = portal().menu
      .map(([id, icon, label]) => `<li><a data-section="${id}" role="button" tabindex="0"><span class="menu-icon">${icon}</span> ${label}</a></li>`).join('');
    Chatbot.show();
    loadSection('overview');
  }

  function loadSection(section) {
    currentSection = section;
    const item = portal().menu.find(([id]) => id === section);
    if (item) $('topTitle').textContent = item[2];
    document.querySelectorAll('#sidebarMenu a').forEach((a) => a.classList.toggle('active', a.dataset.section === section));
    const main = $('mainContent');
    Promise.resolve(portal().render(section, main)).then(() => Motion.reveal(main));
  }

  function exit(message) {
    Api.clearToken();
    user = null;
    Chatbot.hide();
    UI.closeModal();
    $('dashboard').classList.remove('active');
    document.body.classList.remove('in-app');
    $('loginSection').style.display = 'block';
    Motion.jumpToSignin();   // land on the sign-in card, not the intro
    if (message) UI.toast('info', 'Logged out', message);
  }

  $('logoutBtn').addEventListener('click', () => exit('You have been logged out successfully.'));
  Api.setUnauthorizedHandler(() => user && exit('Your session expired. Please sign in again.'));

  // ---------- delegated events ----------
  document.addEventListener('click', (e) => {
    const nav = e.target.closest('#sidebarMenu [data-section]');
    if (nav) return loadSection(nav.dataset.section);

    const exp = e.target.closest('[data-export]');
    if (exp) return UI.handleExport(exp);

    const el = e.target.closest('[data-action]');
    if (!el || !user) return;
    if (el.dataset.action === 'close-modal') return UI.closeModal();
    const fn = portal().actions[el.dataset.action];
    if (fn) fn(el);
  });

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-form]');
    if (!form || !user) return;
    e.preventDefault();
    const fn = portal().forms[form.dataset.form];
    if (fn) fn(form);
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('#sidebarMenu [data-section]')) {
      e.preventDefault();
      loadSection(e.target.dataset.section);
    }
  });

  // simple client-side table search
  document.addEventListener('input', (e) => {
    const id = e.target.dataset && e.target.dataset.filter;
    if (!id) return;
    const q = e.target.value.toLowerCase();
    document.querySelectorAll(`#${id} tbody tr`).forEach((tr) => {
      tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  // ---------- boot ----------
  Motion.init();
  Chatbot.init();
  if (Api.getToken()) {
    Api.get('/auth/me')
      .then((d) => enter({ ...d.user, companyId: d.user.companyId }))
      .catch(() => Api.clearToken());
  }
})();
