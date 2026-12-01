try { if (localStorage.getItem('theme') === 'light') document.documentElement.dataset.theme = 'light'; } catch (e) {}
// زائر بلا حساب: تُخفى القائمة وروابط الصفحات قبل أول رسم (main.js وstyle.css يقرآن هذه العلامة)
(function () {
  var guest = true;
  try { var s = JSON.parse(localStorage.getItem('winutil-session') || 'null'); guest = !(s && s.refresh_token); } catch (e) {}
  if (guest) document.documentElement.classList.add('is-guest');
})();
