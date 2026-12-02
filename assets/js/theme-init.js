// انتقل الموقع إلى Netlify: أي رابط قديم على GitHub Pages يُحوَّل إلى الصفحة نفسها في الرابط الجديد
if (location.hostname === 'wasv3zo-cloud.github.io') {
  window.__moving = true; document.documentElement.style.visibility = 'hidden';
  location.replace('https://winutil-ar.netlify.app' + location.pathname.replace(/^\/winutil-ar(\/|$)/, '/') + location.search + location.hash);
}
try { if (localStorage.getItem('theme') === 'light') document.documentElement.dataset.theme = 'light'; } catch (e) {}
// زائر بلا حساب: تُخفى القائمة وروابط الصفحات قبل أول رسم (main.js وstyle.css يقرآن هذه العلامة)
(function () {
  var guest = true;
  try { var s = JSON.parse(localStorage.getItem('winutil-session') || 'null'); guest = !(s && s.refresh_token); } catch (e) {}
  if (guest) document.documentElement.classList.add('is-guest');
})();
