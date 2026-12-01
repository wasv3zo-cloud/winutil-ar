/* =====================================================================
   config.js — ملف الإعدادات العامة للموقع
   ---------------------------------------------------------------------
   هذا أسهل ملف للتعديل: كل النصوص والروابط المتكررة في كل الصفحات
   موجودة هنا مرة واحدة فقط. غيّر القيمة بين علامتي التنصيص '...'
   واحفظ الملف، وسيتغير الموقع كله تلقائيًا.
   ===================================================================== */

window.SITE = {
  /* اسم الموقع الذي يظهر في الشعار أعلى كل صفحة */
  name: 'WinUtil العربي',

  /* أمر التشغيل — يظهر في كل صندوق نسخ في الموقع */
  command:
    "iex ([Text.Encoding]::UTF8.GetString((New-Object Net.WebClient).DownloadData('https://raw.githubusercontent.com/wasv3zo-cloud/winutil-ar/release/winutil.ps1')).TrimStart([char]0xFEFF))",

  /* قاعدة البيانات (Supabase) للأوامر المختصرة والإحصاءات المجهولة.
     المفتاح هنا هو «المفتاح العام» (publishable) ومكانه الطبيعي في الموقع؛ لا تضع هنا مفتاح service_role أبدًا.
     اتركهما فارغين لتعطيل الميزة، فيعمل المنشئ بالأمر الكامل كما كان. */
  supabaseUrl: 'https://aqjilzpwolxahgnnoihd.supabase.co',
  supabaseKey: 'sb_publishable_r4rqcqA8ptY1eWzO9g8UJw_sj36vndK',

  /* رابط مستودع الأداة على GitHub */
  repo: 'https://github.com/wasv3zo-cloud/winutil-ar',

  /* رابط الإبلاغ عن مشكلة أو طرح سؤال */
  /* ملاحظة: عند تفعيل Issues في إعدادات المستودع غيّره إلى: .../2219was/issues */
  issues: 'https://github.com/wasv3zo-cloud/winutil-ar',

  /* روابط القائمة العلوية: النص الظاهر + مجلد الصفحة (بالنسبة لجذر الموقع).
     لإضافة صفحة جديدة: أنشئ مجلدًا فيه index.html، ثم أضف سطرًا بالشكل نفسه. */
  nav: [
    { label: 'دليل الاستخدام', href: 'guide/' },
    { label: 'التحسينات', href: 'tweaks/' },
    { label: 'البرامج', href: 'apps/' },
    { label: 'منشئ الإعداد', href: 'build/' },
    { label: 'صمّم نسختك', href: 'customize/' },
    { label: 'الأسئلة', href: 'faq/' },
  ],

  /* نص أسفل الصفحة */
  footer: 'مبنية على أداة Chris Titus Tech مفتوحة المصدر · معرّبة بالكامل',
};
