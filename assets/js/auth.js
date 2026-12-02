/* =====================================================================
   auth.js — تسجيل الدخول عبر Supabase دون مكتبات خارجية
   ---------------------------------------------------------------------
   يتكلم مباشرة مع واجهتي Supabase: /auth/v1 (الحسابات) و/rest/v1 (البيانات).
   الجلسة تُحفظ في هذا المتصفح فقط، وكل طلب بيانات يحمل رمز المستخدم،
   فتسمح قاعدة البيانات (RLS) لكل مستخدم بصفوفه وحده.
   ===================================================================== */
(() => {
  const S = window.SITE || {};
  const URL_ = (S.supabaseUrl || '').replace(/\/$/, ''), KEY = S.supabaseKey || '';
  const STORE = 'winutil-session';
  const ACCOUNT = new URL((document.documentElement.dataset.root || '') + 'account/', location.href).href;

  const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || null; } catch (e) { return null; } };
  const save = (s) => { try { s ? localStorage.setItem(STORE, JSON.stringify(s)) : localStorage.removeItem(STORE); } catch (e) {} };
  const keep = (d) => {
    const s = { access_token: d.access_token, refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (+d.expires_in || 3600), user: d.user ? { id: d.user.id, email: d.user.email } : null };
    save(s); return s;
  };

  // رسائل الخطأ بالعربية بدل رسائل الخادم
  const MESSAGES = [
    [/invalid login credentials/i, 'البريد أو كلمة المرور غير صحيحة.'],
    [/email not confirmed/i, 'لم يُفعَّل البريد بعد. افتح رسالة التفعيل التي وصلتك.'],
    [/already registered|already been registered/i, 'هذا البريد مسجّل من قبل. سجّل الدخول، أو استعد كلمة المرور.'],
    [/password should be at least|weak password/i, 'كلمة المرور ضعيفة: 8 أحرف على الأقل، ويُفضّل خلطها بأرقام ورموز.'],
    [/rate limit|too many|over_email_send_rate_limit/i, 'محاولات كثيرة في وقت قصير. انتظر قليلًا ثم حاول مجددًا.'],
    [/unable to validate email|invalid format|email address .* is invalid/i, 'صيغة البريد غير صحيحة.'],
    [/same password|different from the old/i, 'اختر كلمة مرور مختلفة عن السابقة.'],
    [/limit reached/i, 'وصلت إلى الحد الأقصى: 50 إعدادًا محفوظًا. احذف بعضها أولًا.'],
    [/signups not allowed/i, 'التسجيل الجديد متوقف حاليًا.'],
    [/error sending|sending (confirmation|recovery|magic link) email|not authorized|email_address_not_authorized|smtp/i, 'تعذّر إرسال رسالة التفعيل إلى بريدك حاليًا، فلم يُنشأ الحساب. حاول لاحقًا.'],
    [/banned/i, 'هذا الحساب موقوف. تواصل مع إدارة الموقع إن ظننت أن ذلك خطأ.'],
  ];
  const arabic = (m) => (MESSAGES.find(([re]) => re.test(m || '')) || [null, 'حدث خطأ غير متوقع. حاول مجددًا.'])[1];
  class AuthError extends Error {}
  let lastError = '';   // سبب آخر خروج تلقائي (مثل حظر الحساب) لتعرضه الصفحة

  async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
    if (!URL_ || !KEY) throw new AuthError('الحسابات غير مفعّلة في هذا الموقع.');
    let r;
    try {
      r = await fetch(URL_ + path, { method, headers: { apikey: KEY, 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { throw new AuthError('تعذّر الاتصال بالخادم. تحقق من الإنترنت.'); }
    const text = await r.text(); let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!r.ok) {
      const m = data && (data.msg || data.message || data.error_description || data.error_code || data.error);
      throw new AuthError(arabic(typeof m === 'string' ? m : text));
    }
    return data;
  }

  // يعيد جلسة صالحة، ويجدد الرمز قبل انتهائه بدقيقة
  async function session() {
    const s = load(); if (!s) return null;
    if (s.expires_at - 60 > Date.now() / 1000) return s;
    try { return keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })); }
    catch (e) { save(null); lastError = e.message; return null; }
  }

  // روابط البريد (التفعيل والاستعادة) تعود إلى الموقع ومعها الرمز بعد #
  async function consumeHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.get('access_token') && !p.get('error')) return null;
    history.replaceState(null, '', location.pathname + location.search);
    if (p.get('error')) return { error: /expired|invalid/i.test(p.get('error_description') || p.get('error_code') || '')
      ? 'انتهت صلاحية الرابط أو استُخدم من قبل. اطلب رابطًا جديدًا.' : arabic(p.get('error_description')) };
    const user = await call('/auth/v1/user', { token: p.get('access_token') }).catch(() => null);
    keep({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'),
      expires_at: +p.get('expires_at') || 0, expires_in: p.get('expires_in'), user });
    return { type: p.get('type') || 'signin' };
  }

  async function data(path, opts = {}) {
    const s = await session(); if (!s) throw new AuthError('انتهت الجلسة. سجّل الدخول مجددًا.');
    return call('/rest/v1/' + path, { ...opts, token: s.access_token });
  }

  // يتحقق من الخادم أن الحساب ما زال نشطًا: الحظر أو الحذف يُنهي الجلسة فورًا بدل انتظار انتهاء الرمز
  async function active() {
    const s = await session(); if (!s) return false;
    let st;
    try { st = await call('/rest/v1/rpc/account_status', { method: 'POST', body: {}, token: s.access_token }); }
    catch (e) {
      if (/تعذّر الاتصال/.test(e.message)) return true;   // انقطاع الشبكة لا يُخرج المستخدم
      st = { active: false };
    }
    if (st && st.active) return true;
    save(null);
    lastError = banMessage(st || {});
    window.dispatchEvent(new CustomEvent('auth:kicked', { detail: lastError }));
    throw new AuthError(lastError);
  }

  // «موقوف حتى …، متبقٍ …» — أو «نهائيًا» إن تجاوز الحظر عشر سنوات
  function banMessage(st) {
    if (st.deleted) return 'حُذف هذا الحساب، فلم يعد الدخول إليه ممكنًا.';
    if (!st.banned_until) return 'انتهت الجلسة. سجّل الدخول مجددًا.';
    const until = new Date(st.banned_until), left = until - Date.now();
    if (left > 10 * 365 * 864e5) return 'حسابك موقوف نهائيًا. تواصل مع إدارة الموقع إن ظننت أن ذلك خطأ.';
    const when = until.toLocaleString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const m = Math.max(1, Math.ceil(left / 6e4)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    const unit = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);
    const parts = [d && unit(d, 'يوم', 'يومان', 'أيام', 'يومًا'), h && unit(h, 'ساعة', 'ساعتان', 'ساعات', 'ساعة'), !d && mm && unit(mm, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة')].filter(Boolean);
    return `حسابك موقوف حتى ${when} (متبقٍ ${parts.join(' و')}). يمكنك الدخول بعد انتهاء المدة.`;
  }

  // طرد سريع: فحص كل دقيقة وعند العودة إلى التبويب، لمن سجّل الدخول فقط
  const watch = () => { if (load()) active().catch(() => {}); };
  setInterval(watch, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) watch(); });

  // الصفحات المقفلة (gate.js): من انتهت جلسته أو حُظر يعود إلى «حسابي» ومعه السبب والصفحة التي كان فيها
  function sendToAccount(reason) {
    try { if (reason) sessionStorage.setItem('winutil-kick', reason); } catch (e) {}
    location.replace(ACCOUNT + '?next=' + encodeURIComponent(location.pathname + location.search + location.hash));
  }
  if (window.__gated) {
    window.addEventListener('auth:kicked', (e) => sendToAccount(e.detail));
    active().then((ok) => { if (!ok) sendToAccount(lastError || 'انتهت الجلسة. سجّل الدخول مجددًا.'); }).catch(() => {});
  }

  window.Auth = {
    enabled: !!(URL_ && KEY), AuthError,
    session, consumeHash, active, lastError: () => lastError,
    user: () => (load() || {}).user || null,
    async signIn(email, password) { return keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); },
    // إن كان تفعيل البريد مطلوبًا لا تعود جلسة، فيعرض الموقع «افتح بريدك»
    async signUp(email, password) {
      const d = await call('/auth/v1/signup?redirect_to=' + encodeURIComponent(ACCOUNT), { method: 'POST', body: { email, password } });
      if (d && d.access_token) { keep(d); return { signedIn: true }; }
      if (d && d.identities && d.identities.length === 0) throw new AuthError(arabic('already registered'));
      return { signedIn: false };
    },
    recover: (email) => call('/auth/v1/recover?redirect_to=' + encodeURIComponent(ACCOUNT), { method: 'POST', body: { email } }),
    async updatePassword(password) { const s = await session(); return call('/auth/v1/user', { method: 'PUT', body: { password }, token: s && s.access_token }); },
    async signOut() { const s = load(); save(null); if (s) await call('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(() => {}); },
    configs: {
      list: () => data('user_configs?select=id,name,keys,created_at&order=created_at.desc'),
      add: (name, keys) => data('user_configs', { method: 'POST', body: { name, keys }, headers: { Prefer: 'return=representation' } }),
      remove: (id) => data('user_configs?id=eq.' + encodeURIComponent(id), { method: 'DELETE' }),
    },
  };
})();
