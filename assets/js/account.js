/* account.js — صفحة «حسابي»: الدخول، إنشاء الحساب، الاستعادة، والإعدادات المحفوظة */
(async () => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const show = (id) => ['#accLoading', '#authBox', '#resetBox', '#dashBox'].forEach((x) => { $(x).hidden = x !== id; });
  const msg = (box, text, ok) => { $(box).innerHTML = text ? `<p class="${ok ? 'form-ok' : 'form-error'}">${esc(text)}</p>` : ''; };
  const toast = (m) => { const t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200); };
  const busy = (form, on) => form.querySelectorAll('button, input').forEach((e) => { e.disabled = on; });
  const A = window.Auth;

  // بعد الدخول: العودة إلى الصفحة التي طلبها الزائر قبل تحويله هنا (داخل الموقع فقط)
  const BASE = new URL(document.documentElement.dataset.root || '../', location.href).pathname;
  const nextUrl = (() => {
    const n = (new URLSearchParams(location.search).get('next') || '').replace(/^\/winutil-ar\//, '/');   // روابط من الموقع القديم
    return n.startsWith(BASE) && !n.startsWith('//') && !n.includes('\\') && !n.startsWith(BASE + 'account/') ? n : '';
  })();
  const afterLogin = (fallback) => { if (nextUrl) location.replace(nextUrl); else fallback(); };
  // سبب التحويل من صفحة أخرى (انتهاء الجلسة أو الحظر)، وإشعار مؤجَّل من تحميل سابق
  const take = (k) => { try { const v = sessionStorage.getItem(k) || ''; sessionStorage.removeItem(k); return v; } catch (e) { return ''; } };
  const kick = take('winutil-kick'), pendingToast = take('winutil-toast');
  if (pendingToast) setTimeout(() => toast(pendingToast), 300);

  // للزائر والمسجّل تخطيطان مختلفان (الشريط العلوي والصفحة)، تحددهما theme-init.js قبل الرسم.
  // عند تغيّر الحالة (دخول، خروج، طرد) يُعاد تحميل الصفحة لتظهر بالتخطيط الصحيح.
  const guestLayout = document.documentElement.classList.contains('is-guest');
  if (!guestLayout) $('#accEmail').textContent = (A.user() || {}).email || '';   // اللوحة ظاهرة من أول رسم: البريد من الجلسة المحفوظة
  const reload = (key, text) => { try { if (text) sessionStorage.setItem(key, text); } catch (e) {} location.replace(location.pathname); };

  // الحسابات معطّلة (لا قاعدة بيانات في config.js): الموقع عام، فلا معنى لهذه الصفحة
  if (!A || !A.enabled) { location.replace(document.documentElement.dataset.root || '../'); return; }

  // رابط من البريد: تفعيل الحساب أو استعادة كلمة المرور
  let link = null;
  try { link = await A.consumeHash(); } catch (e) { link = { error: e.message }; }

  async function dashboard(welcome) {
    if (guestLayout) return reload('winutil-toast', welcome || '');
    const u = A.user(); if (!u) return showAuth();
    try { if (!(await A.active())) throw new Error(A.lastError() || 'انتهت الجلسة. سجّل الدخول مجددًا.'); }
    catch (e) { return showAuth(e.message); }
    $('#accEmail').textContent = u.email || '';
    show('#dashBox'); renderList();
    if (welcome) toast(welcome);
  }
  function showAuth(text) {
    if (!guestLayout) return reload('winutil-kick', text || '');
    show('#authBox'); if (text) msg('#authMsg', text);
  }

  // رابط المنشئ يعيد الاختيارات نفسها (#a=…&t=…)
  const builderLink = (keys) => {
    const a = keys.filter((k) => k.startsWith('WPFInstall')).map((k) => k.slice(10));
    const t = keys.filter((k) => k.startsWith('WPFTweaks')).map((k) => k.slice(9));
    return '../build/#' + [a.length ? 'a=' + a.join(',') : '', t.length ? 't=' + t.join(',') : ''].filter(Boolean).join('&');
  };
  const date = (d) => new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });

  async function renderList() {
    const box = $('#cfgList');
    try {
      const rows = await A.configs.list();
      box.innerHTML = rows.length ? rows.map((r) => {
        const apps = r.keys.filter((k) => k.startsWith('WPFInstall')).length;
        return `<div class="cfg-item">
          <div><b>${esc(r.name)}</b><span class="muted small">${apps} برنامج و${r.keys.length - apps} تحسين · ${date(r.created_at)}</span></div>
          <div class="cfg-item__act"><a class="btn btn--ghost btn--sm" href="${esc(builderLink(r.keys))}">افتح في المنشئ</a>
          <button class="btn btn--link btn--sm" data-del="${esc(r.id)}" data-name="${esc(r.name)}">حذف</button></div></div>`;
      }).join('') : '<p class="muted">لا توجد إعدادات محفوظة بعد. اختر ما تريد في المنشئ ثم اضغط «احفظ في حسابي».</p>';
    } catch (e) {
      box.innerHTML = ''; msg('#dashMsg', e.message);
      try { await A.active(); } catch (err) { showAuth(err.message); }
    }
  }

  // الحذف بضغطتين: الأولى تطلب التأكيد، والثانية تحذف (بدل نافذة confirm)
  $('#cfgList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'اضغط مجددًا للتأكيد'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'حذف'; }, 4000); return; }
    b.disabled = true;
    try { await A.configs.remove(b.dataset.del); toast(`حُذف «${b.dataset.name}»`); renderList(); }
    catch (err) { b.disabled = false; msg('#dashMsg', err.message); }
  });

  $('#signOutBtn').addEventListener('click', async () => { await A.signOut(); reload('winutil-toast', 'سجّلت الخروج'); });

  const valid = (email, pass) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'اكتب بريدًا إلكترونيًا صحيحًا.';
    if (pass !== null && (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/[0-9]/.test(pass))) return 'كلمة المرور 8 أحرف على الأقل، وفيها حروف إنجليزية وأرقام معًا.';
    return '';
  };

  $('#fSignIn').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, email = f.email.value.trim(), pass = f.password.value;
    const bad = valid(email, pass); if (bad) return msg('#authMsg', bad);
    busy(f, true); msg('#authMsg', '');
    try { await A.signIn(email, pass); f.reset(); afterLogin(() => dashboard('أهلًا بك')); }
    catch (err) { msg('#authMsg', err.message); } finally { busy(f, false); }
  });

  $('#fSignUp').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, email = f.email.value.trim(), pass = f.password.value;
    const bad = valid(email, pass) || (pass !== f.password2.value ? 'كلمتا المرور غير متطابقتين.' : '');
    if (bad) return msg('#authMsg', bad);
    busy(f, true); msg('#authMsg', '');
    try {
      const r = await A.signUp(email, pass); f.reset();
      if (r.signedIn) afterLogin(() => dashboard('أُنشئ حسابك، أهلًا بك'));
      else msg('#authMsg', `إن كان ${email} صالحًا وغير مسجّل من قبل فسيصله رابط التفعيل. افتحه ثم سجّل الدخول، وإن لم يصل فافحص مجلد الرسائل غير المرغوبة. وإن كان لك حساب فسجّل الدخول أو استعد كلمة المرور.`, true);
    } catch (err) { msg('#authMsg', err.message); } finally { busy(f, false); }
  });

  $('#forgotBtn').addEventListener('click', async () => {
    const email = $('#fSignIn').email.value.trim();
    if (valid(email, null)) return msg('#authMsg', 'اكتب بريدك في الخانة أولًا، ثم اضغط «نسيت كلمة المرور؟».');
    try { await A.recover(email); msg('#authMsg', `إن كان ${email} مسجّلًا فسيصله رابط لتعيين كلمة مرور جديدة.`, true); }
    catch (err) { msg('#authMsg', err.message); }
  });

  $('#resetBox').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, pass = f.password.value;
    if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/[0-9]/.test(pass)) return msg('#resetMsg', 'كلمة المرور 8 أحرف على الأقل، وفيها حروف إنجليزية وأرقام معًا.');
    busy(f, true);
    try { await A.updatePassword(pass); f.reset(); afterLogin(() => dashboard('غُيّرت كلمة المرور')); }
    catch (err) { msg('#resetMsg', err.message); } finally { busy(f, false); }
  });

  // طُرد أثناء فتح الصفحة (حظر أو حذف): يعود نموذج الدخول ومعه السبب والمدة
  window.addEventListener('auth:kicked', (e) => showAuth(e.detail));

  // زر «إظهار» داخل كل خانة كلمة مرور ليتأكد الزائر مما كتب
  document.querySelectorAll('.account__card input[type=password]').forEach((inp) => {
    const wrap = document.createElement('span'); wrap.className = 'pw-wrap';
    inp.replaceWith(wrap); wrap.append(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pw-toggle';
    const set = (shown) => { inp.type = shown ? 'text' : 'password'; b.textContent = shown ? 'إخفاء' : 'إظهار';
      b.setAttribute('aria-pressed', String(shown)); b.setAttribute('aria-label', shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'); };
    b.addEventListener('click', () => { set(inp.type === 'password'); inp.focus(); });
    inp.form && inp.form.addEventListener('reset', () => set(false));
    set(false); wrap.append(b);
  });

  // البداية
  if (link && link.error) return showAuth(link.error);
  if (link && link.type === 'recovery') { show('#resetBox'); return; }
  if (await A.session()) {
    if (nextUrl && !link) { try { if (await A.active()) return location.replace(nextUrl); } catch (e) { return showAuth(e.message); } }
    dashboard(link ? 'فُعّل حسابك' : '');
  } else {
    const why = kick || A.lastError();
    showAuth(why);
  }
})();
