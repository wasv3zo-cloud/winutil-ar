/* gate.js — الموقع للمسجّلين فقط
   يُحمَّل في <head> قبل رسم الصفحة: من لا جلسة له يُحوَّل فورًا إلى صفحة «حسابي»
   ومعه عنوان الصفحة التي أرادها، فيعود إليها بعد الدخول.
   هذا قفل للواجهة فقط: الموقع صفحات ثابتة، والحماية الحقيقية للبيانات
   في قاعدة البيانات (RLS). صفحتا «حسابي» و404 لا تحمّلان هذا الملف.            */
(function () {
  if (window.__moving) return;   // theme-init.js ينقل الزائر إلى الرابط الجديد
  var root = document.documentElement.getAttribute('data-root') || '';
  var has = false;
  try { var s = JSON.parse(localStorage.getItem('winutil-session') || 'null'); has = !!(s && s.refresh_token); } catch (e) {}
  if (has) { window.__gated = true; return; }
  var next = location.pathname + location.search + location.hash;
  location.replace(root + 'account/?next=' + encodeURIComponent(next));
  document.documentElement.style.visibility = 'hidden';   // لا يظهر شيء من الصفحة أثناء التحويل
})();
