/* SalaamStreet — content.js (classic script)
   Reference content: the 99 Names of Allah, juz boundaries, the morning and
   evening adhkar sequence, the Arabic alphabet, and the Qur'an translations
   offered in the reader. Exposed on window.SS. */
(function () {
  "use strict";
  window.SS = window.SS || {};

  /* ── The Most Beautiful Names (al-Asma' al-Husna) ─────────────────
     The commonly circulated list of 99, following the narration in
     at-Tirmidhi 3507. Scholars differ on exactly which names that list
     contains; the Names themselves are affirmed in the Qur'an and Sunnah. */
  var N = [
    ["الرحمن", "Ar-Rahman", "The Most Compassionate"],
    ["الرحيم", "Ar-Rahim", "The Most Merciful"],
    ["الملك", "Al-Malik", "The King"],
    ["القدوس", "Al-Quddus", "The Most Holy"],
    ["السلام", "As-Salam", "The Source of Peace"],
    ["المؤمن", "Al-Mu'min", "The Granter of Security"],
    ["المهيمن", "Al-Muhaymin", "The Guardian"],
    ["العزيز", "Al-'Aziz", "The Almighty"],
    ["الجبار", "Al-Jabbar", "The Compeller"],
    ["المتكبر", "Al-Mutakabbir", "The Supreme"],
    ["الخالق", "Al-Khaliq", "The Creator"],
    ["البارئ", "Al-Bari'", "The Maker"],
    ["المصور", "Al-Musawwir", "The Fashioner of Forms"],
    ["الغفار", "Al-Ghaffar", "The Ever-Forgiving"],
    ["القهار", "Al-Qahhar", "The Subduer"],
    ["الوهاب", "Al-Wahhab", "The Bestower"],
    ["الرزاق", "Ar-Razzaq", "The Provider"],
    ["الفتاح", "Al-Fattah", "The Opener"],
    ["العليم", "Al-'Alim", "The All-Knowing"],
    ["القابض", "Al-Qabid", "The Withholder"],
    ["الباسط", "Al-Basit", "The Extender"],
    ["الخافض", "Al-Khafid", "The Abaser"],
    ["الرافع", "Ar-Rafi'", "The Exalter"],
    ["المعز", "Al-Mu'izz", "The Giver of Honour"],
    ["المذل", "Al-Mudhill", "The Giver of Dishonour"],
    ["السميع", "As-Sami'", "The All-Hearing"],
    ["البصير", "Al-Basir", "The All-Seeing"],
    ["الحكم", "Al-Hakam", "The Judge"],
    ["العدل", "Al-'Adl", "The Utterly Just"],
    ["اللطيف", "Al-Latif", "The Subtle, the Kind"],
    ["الخبير", "Al-Khabir", "The All-Aware"],
    ["الحليم", "Al-Halim", "The Forbearing"],
    ["العظيم", "Al-'Azim", "The Magnificent"],
    ["الغفور", "Al-Ghafur", "The All-Forgiving"],
    ["الشكور", "Ash-Shakur", "The Most Appreciative"],
    ["العلي", "Al-'Aliyy", "The Most High"],
    ["الكبير", "Al-Kabir", "The Most Great"],
    ["الحفيظ", "Al-Hafiz", "The Preserver"],
    ["المقيت", "Al-Muqit", "The Sustainer"],
    ["الحسيب", "Al-Hasib", "The Reckoner"],
    ["الجليل", "Al-Jalil", "The Majestic"],
    ["الكريم", "Al-Karim", "The Most Generous"],
    ["الرقيب", "Ar-Raqib", "The Watchful"],
    ["المجيب", "Al-Mujib", "The Responsive"],
    ["الواسع", "Al-Wasi'", "The All-Encompassing"],
    ["الحكيم", "Al-Hakim", "The All-Wise"],
    ["الودود", "Al-Wadud", "The Most Loving"],
    ["المجيد", "Al-Majid", "The Most Glorious"],
    ["الباعث", "Al-Ba'ith", "The Resurrector"],
    ["الشهيد", "Ash-Shahid", "The Witness"],
    ["الحق", "Al-Haqq", "The Truth"],
    ["الوكيل", "Al-Wakil", "The Trustee"],
    ["القوي", "Al-Qawiyy", "The All-Strong"],
    ["المتين", "Al-Matin", "The Firm"],
    ["الولي", "Al-Waliyy", "The Protecting Friend"],
    ["الحميد", "Al-Hamid", "The Praiseworthy"],
    ["المحصي", "Al-Muhsi", "The Accounter"],
    ["المبدئ", "Al-Mubdi'", "The Originator"],
    ["المعيد", "Al-Mu'id", "The Restorer"],
    ["المحيي", "Al-Muhyi", "The Giver of Life"],
    ["المميت", "Al-Mumit", "The Bringer of Death"],
    ["الحي", "Al-Hayy", "The Ever-Living"],
    ["القيوم", "Al-Qayyum", "The Sustainer of All"],
    ["الواجد", "Al-Wajid", "The Finder"],
    ["الماجد", "Al-Maajid", "The Noble"],
    ["الواحد", "Al-Wahid", "The One"],
    ["الأحد", "Al-Ahad", "The Unique"],
    ["الصمد", "As-Samad", "The Eternal Refuge"],
    ["القادر", "Al-Qadir", "The All-Capable"],
    ["المقتدر", "Al-Muqtadir", "The All-Powerful"],
    ["المقدم", "Al-Muqaddim", "The Expediter"],
    ["المؤخر", "Al-Mu'akhkhir", "The Delayer"],
    ["الأول", "Al-Awwal", "The First"],
    ["الآخر", "Al-Akhir", "The Last"],
    ["الظاهر", "Az-Zahir", "The Manifest"],
    ["الباطن", "Al-Batin", "The Hidden"],
    ["الوالي", "Al-Wali", "The Governor"],
    ["المتعالي", "Al-Muta'ali", "The Supremely Exalted"],
    ["البر", "Al-Barr", "The Source of Goodness"],
    ["التواب", "At-Tawwab", "The Accepter of Repentance"],
    ["المنتقم", "Al-Muntaqim", "The Avenger"],
    ["العفو", "Al-'Afuww", "The Pardoner"],
    ["الرؤوف", "Ar-Ra'uf", "The Most Kind"],
    ["مالك الملك", "Malik al-Mulk", "Owner of All Sovereignty"],
    ["ذو الجلال والإكرام", "Dhul-Jalali wal-Ikram", "Lord of Majesty and Generosity"],
    ["المقسط", "Al-Muqsit", "The Equitable"],
    ["الجامع", "Al-Jami'", "The Gatherer"],
    ["الغني", "Al-Ghaniyy", "The Self-Sufficient"],
    ["المغني", "Al-Mughni", "The Enricher"],
    ["المانع", "Al-Mani'", "The Preventer"],
    ["الضار", "Ad-Darr", "The Bringer of Harm"],
    ["النافع", "An-Nafi'", "The Bringer of Benefit"],
    ["النور", "An-Nur", "The Light"],
    ["الهادي", "Al-Hadi", "The Guide"],
    ["البديع", "Al-Badi'", "The Incomparable Originator"],
    ["الباقي", "Al-Baqi", "The Everlasting"],
    ["الوارث", "Al-Warith", "The Inheritor"],
    ["الرشيد", "Ar-Rashid", "The Guide to the Right Path"],
    ["الصبور", "As-Sabur", "The Most Patient"],
  ];
  SS.NAMES = N.map(function (n, i) { return { n: i + 1, ar: n[0], tr: n[1], en: n[2] }; });

  /* ── Juz boundaries: [surah, ayah] where each juz begins ───────────── */
  SS.JUZ = [
    [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
    [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
    [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
  ];

  /* ── Qur'an translations offered in the reader (AlQuran Cloud editions) ── */
  SS.TRANSLATIONS = [
    { id: "en.sahih", label: "English — Saheeh International", lang: "en", dir: "ltr" },
    { id: "ur.jalandhry", label: "اردو — جالندھری (Urdu)", lang: "ur", dir: "rtl" },
    { id: "id.indonesian", label: "Bahasa Indonesia — Kemenag", lang: "id", dir: "ltr" },
    { id: "tr.diyanet", label: "Türkçe — Diyanet İşleri", lang: "tr", dir: "ltr" },
    { id: "bn.bengali", label: "বাংলা — Muhiuddin Khan (Bengali)", lang: "bn", dir: "ltr" },
    { id: "fr.hamidullah", label: "Français — Hamidullah", lang: "fr", dir: "ltr" },
    { id: "ru.kuliev", label: "Русский — Кулиев", lang: "ru", dir: "ltr" },
    { id: "ms.basmeih", label: "Bahasa Melayu — Basmeih", lang: "ms", dir: "ltr" },
    { id: "es.cortes", label: "Español — Cortés", lang: "es", dir: "ltr" },
    { id: "de.bubenheim", label: "Deutsch — Bubenheim & Elyas", lang: "de", dir: "ltr" },
  ];

  /* ── Morning & evening adhkar (guided sequence) ──────────────────────
     Items are either Qur'an passages (fetched from the Qur'an API so the
     text is always the authentic Uthmani text), references to SS.DUAS, or
     inline entries. `when`: "both" | "morning" | "evening". */
  SS.ADHKAR = [
    { id: "kursi", when: "both", count: 1, quran: [[2, 255]], titleEn: "Ayat al-Kursi", source: "Qur'an 2:255 — recited morning and evening (Hisn al-Muslim)" },
    { id: "quls", when: "both", count: 3, quran: [[112, 0], [113, 0], [114, 0]], titleEn: "Al-Ikhlas, Al-Falaq and An-Nas", source: "Abu Dawud 5082; At-Tirmidhi 3575" },
    { id: "asbahna", when: "morning", count: 1, dua: "asbahna" },
    {
      id: "amsayna", when: "evening", count: 1, titleEn: "Upon entering the evening",
      arabic: "اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ",
      transliteration: "Allahumma bika amsayna, wa bika asbahna, wa bika nahya, wa bika namutu, wa ilaykal-masir.",
      translationEn: "O Allah, by You we enter the evening and by You we enter the morning; by You we live and by You we die, and to You is the final return.",
      source: "At-Tirmidhi 3391",
    },
    { id: "sayyid", when: "both", count: 1, dua: "sayyid-istighfar" },
    { id: "bismillah", when: "both", count: 3, dua: "bismillah-protection" },
    { id: "radeetu", when: "both", count: 3, dua: "radeetu" },
    {
      id: "kalimat", when: "evening", count: 3, titleEn: "Refuge in Allah's perfect words",
      arabic: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
      transliteration: "A'udhu bikalimatillahit-tammati min sharri ma khalaq.",
      translationEn: "I seek refuge in the perfect words of Allah from the evil of what He has created.",
      source: "Sahih Muslim 2709",
    },
    {
      id: "subhanallah-bihamdihi", when: "both", count: 100, titleEn: "Glory and praise",
      arabic: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
      transliteration: "SubhanAllahi wa bihamdihi.",
      translationEn: "Glory be to Allah, and praise be to Him.",
      source: "Sahih Muslim 2692",
    },
    {
      id: "tahlil-100", when: "morning", count: 100, titleEn: "Declaration of Oneness",
      arabic: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
      transliteration: "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamd, wa huwa 'ala kulli shay'in qadir.",
      translationEn: "There is no god but Allah alone, without partner. His is the dominion and His is the praise, and He is over all things capable.",
      source: "Sahih al-Bukhari 3293 (said 100 times in a day)",
    },
  ];

  /* ── Arabic alphabet ─────────────────────────────────────────────────
     [letter, name (Arabic), name (English), sound hint, connects to the next letter?] */
  var L = [
    ["ا", "ألف", "Alif", "Long ‘aa’, or a carrier for hamza", false],
    ["ب", "باء", "Ba", "‘b’ as in book", true],
    ["ت", "تاء", "Ta", "‘t’ as in tea (light)", true],
    ["ث", "ثاء", "Tha", "‘th’ as in think", true],
    ["ج", "جيم", "Jim", "‘j’ as in jam", true],
    ["ح", "حاء", "Ha", "A breathy ‘h’ from the middle of the throat", true],
    ["خ", "خاء", "Kha", "‘kh’ like the ‘ch’ in Scottish loch", true],
    ["د", "دال", "Dal", "‘d’ as in door (light)", false],
    ["ذ", "ذال", "Dhal", "‘th’ as in this", false],
    ["ر", "راء", "Ra", "A rolled ‘r’", false],
    ["ز", "زاي", "Zay", "‘z’ as in zoo", false],
    ["س", "سين", "Sin", "‘s’ as in sun", true],
    ["ش", "شين", "Shin", "‘sh’ as in shoe", true],
    ["ص", "صاد", "Sad", "A heavy, full-mouthed ‘s’", true],
    ["ض", "ضاد", "Dad", "A heavy ‘d’ — the sound unique to Arabic", true],
    ["ط", "طاء", "Ta", "A heavy ‘t’", true],
    ["ظ", "ظاء", "Za", "A heavy ‘th’ as in this", true],
    ["ع", "عين", "'Ayn", "A voiced sound from the middle of the throat", true],
    ["غ", "غين", "Ghayn", "A gargled ‘gh’, like the French ‘r’", true],
    ["ف", "فاء", "Fa", "‘f’ as in fan", true],
    ["ق", "قاف", "Qaf", "A deep ‘q’ from the back of the throat", true],
    ["ك", "كاف", "Kaf", "‘k’ as in kite", true],
    ["ل", "لام", "Lam", "‘l’ as in lamp", true],
    ["م", "ميم", "Mim", "‘m’ as in moon", true],
    ["ن", "نون", "Nun", "‘n’ as in noon", true],
    ["ه", "هاء", "Ha", "‘h’ as in hat", true],
    ["و", "واو", "Waw", "‘w’ as in water, or a long ‘oo’", false],
    ["ي", "ياء", "Ya", "‘y’ as in yes, or a long ‘ee’", true],
  ];
  SS.LETTERS = L.map(function (l) { return { ch: l[0], nameAr: l[1], name: l[2], hint: l[3], joins: l[4] }; });

  /* Short vowels and other marks, shown on the letter ب. */
  SS.HARAKAT = [
    { mark: "بَ", name: "Fatha", ar: "فتحة", sound: "ba", hint: "A short ‘a’ — a small stroke above the letter." },
    { mark: "بِ", name: "Kasra", ar: "كسرة", sound: "bi", hint: "A short ‘i’ — a small stroke below the letter." },
    { mark: "بُ", name: "Damma", ar: "ضمة", sound: "bu", hint: "A short ‘u’ — a small curl above the letter." },
    { mark: "بْ", name: "Sukun", ar: "سكون", sound: "b", hint: "No vowel — the letter is stopped." },
    { mark: "بّ", name: "Shadda", ar: "شدة", sound: "bb", hint: "The letter is doubled (held slightly longer)." },
    { mark: "بً", name: "Tanwin fath", ar: "تنوين فتح", sound: "ban", hint: "‘-an’ at the end of a word." },
    { mark: "بٍ", name: "Tanwin kasr", ar: "تنوين كسر", sound: "bin", hint: "‘-in’ at the end of a word." },
    { mark: "بٌ", name: "Tanwin damm", ar: "تنوين ضم", sound: "bun", hint: "‘-un’ at the end of a word." },
    { mark: "بَا", name: "Long a (alif)", ar: "مد بالألف", sound: "baa", hint: "Fatha followed by alif makes a long ‘aa’." },
    { mark: "بِي", name: "Long i (ya)", ar: "مد بالياء", sound: "bee", hint: "Kasra followed by ya makes a long ‘ee’." },
    { mark: "بُو", name: "Long u (waw)", ar: "مد بالواو", sound: "boo", hint: "Damma followed by waw makes a long ‘oo’." },
  ];

  /* ── Version & release notes (newest first) ──────────────────────── */
  SS.VERSION = "3.1.3";
  SS.CHANGELOG = [
    {
      v: "3.1.3", date: "2026-12-26",
      en: "A link to the Shop", ar: "رابط إلى المتجر",
      den: "The SalaamStreet Shop is in beta at shop.salaamstreet.com. Nothing is on sale yet, and SalaamStreet itself stays free.",
      dar: "متجر SalaamStreet متاح الآن كنسخة تجريبية على shop.salaamstreet.com. لا شيء معروض للبيع بعد، ويبقى SalaamStreet نفسه مجانيًا.",
      groups: [
        { en: "Shop", ar: "المتجر", items: [
          { en: "Shop is in the sidebar on computers and in All on phones", ar: "المتجر في القائمة الجانبية على الحواسيب، وفي «الكل» على الهواتف" },
          { en: "Your SalaamStreet account works there too. The shop never sees your prayers, Qur'an progress or bookmarks", ar: "حسابك في SalaamStreet يعمل هناك أيضًا. ولا يرى المتجر صلواتك ولا تقدمك في القرآن ولا إشاراتك المرجعية" },
        ] },
      ],
    },
    {
      v: "3.1.2", date: "2026-12-26",
      en: "Modes are hidden", ar: "إخفاء الأوضاع",
      den: "Modes no longer show anywhere in SalaamStreet. Nothing was deleted: if you had chosen a mode, it's kept and can come back in a later update.",
      dar: "لم تعد الأوضاع تظهر في أي مكان في SalaamStreet. لم يُحذف شيء: إن كنت قد اخترت وضعًا فهو محفوظ ويمكن أن يعود في تحديث لاحق.",
      groups: [
        { en: "Modes", ar: "الأوضاع", items: [
          { en: "No more Modes or Family & Kids Mode cards on the Account page", ar: "لا مزيد من بطاقتي الأوضاع ووضع العائلة والأطفال في صفحة الحساب" },
          { en: "No more \"try Mosque Mode\" tips on the Mosques page, Travel or Hajj tips elsewhere, mode badge at the top or mode panel on Home", ar: "لا مزيد من اقتراح «جرّب وضع المسجد» في صفحة المساجد، ولا اقتراحات السفر أو الحج، ولا شارة الوضع في الأعلى، ولا لوحة الوضع في الرئيسية" },
          { en: "Old links to Modes and Family open Home instead", ar: "الروابط القديمة إلى الأوضاع والعائلة تفتح الرئيسية بدلًا منها" },
        ] },
      ],
    },
    {
      v: "3.1.1", date: "2026-12-26",
      en: "An easier-to-spot Qibla button", ar: "زر قبلة أوضح",
      den: "The Qibla button on the Prayer page is now a big green button in the next prayer's card, so it's easy to find.",
      dar: "أصبح زر القبلة في صفحة الصلاة زرًا أخضر كبيرًا داخل بطاقة الصلاة القادمة، فيسهل العثور عليه.",
      groups: [
        { en: "Prayer page", ar: "صفحة الصلاة", items: [
          { en: "The Qibla button is filled green and larger, right under the next prayer's time on phones and tablets", ar: "زر القبلة أخضر ممتلئ وأكبر، تحت وقت الصلاة القادمة مباشرة على الهواتف والأجهزة اللوحية" },
          { en: "On computers it sits beside the next prayer's time", ar: "وعلى الحواسيب يظهر بجانب وقت الصلاة القادمة" },
        ] },
      ],
    },
    {
      v: "3.1.0", date: "2026-12-26",
      en: "The dome menu", ar: "قائمة القبة",
      den: "A new way around SalaamStreet on your phone: the round button in the middle of the bottom bar opens a half-dome of shortcuts. The Qibla is now on the Prayer page, and Settings has its own tab, with your account at the top.",
      dar: "طريقة جديدة للتنقل في SalaamStreet على هاتفك: الزر الدائري في وسط الشريط السفلي يفتح نصف قبة من الاختصارات. أصبحت القبلة في صفحة الصلاة، وصار للإعدادات تبويب خاص بها وحسابك في أعلاها.",
      groups: [
        { en: "Bottom bar", ar: "الشريط السفلي", items: [
          { en: "The bottom bar is now Home, Qur'an, the round button, Prayer and Settings", ar: "أصبح الشريط السفلي: الرئيسية، القرآن، الزر الدائري، الصلاة، الإعدادات" },
          { en: "The round button opens a half-dome with Calendar, Mosques, Duas, SalaamStreet AI, About and All. Tap the X or anywhere outside it to close it", ar: "يفتح الزر الدائري نصف قبة فيها التقويم والمساجد والأدعية ومساعد SalaamStreet الذكي وحول والكل. اضغط X أو أي مكان خارجها لإغلاقها" },
          { en: "All opens every other page: Qibla, Hadith, 99 Names, Stories, Offline and more", ar: "«الكل» يفتح بقية الصفحات: القبلة والحديث وأسماء الله الحسنى والقصص ودون اتصال وغيرها" },
        ] },
        { en: "Prayer and Settings", ar: "الصلاة والإعدادات", items: [
          { en: "A Qibla button sits right next to the next prayer on the Prayer page", ar: "زر القبلة بجانب الصلاة القادمة مباشرة في صفحة الصلاة" },
          { en: "Settings has your account at the top: sign in, your profile and sync", ar: "حسابك في أعلى الإعدادات: تسجيل الدخول وملفك الشخصي والمزامنة" },
          { en: "Nothing was removed and old links still work. On tablets and computers the sidebar is the same as before", ar: "لم يُحذف شيء وما زالت الروابط القديمة تعمل. وعلى الأجهزة اللوحية والحواسيب بقي الشريط الجانبي كما كان" },
        ] },
      ],
    },
    {
      v: "3.0.7", date: "2026-12-26",
      en: "A tidier menu", ar: "قائمة أبسط",
      den: "The menu is shorter, so the things you use most are easier to find. Nothing was removed: the pages that left the menu still open from links.",
      dar: "أصبحت القائمة أقصر، فيسهل الوصول إلى ما تستخدمه أكثر. لم يُحذف شيء: ما زالت الصفحات التي خرجت من القائمة تُفتح من الروابط.",
      groups: [
        { en: "Menu", ar: "القائمة", items: [
          { en: "Modes, NVHS MSA, Adhkar, Dhikr and Learn Arabic are no longer in the More menu or the sidebar", ar: "لم تعد الأوضاع ورابطة NVHS MSA والأذكار والذكر وتعلّم العربية في قائمة «المزيد» ولا في الشريط الجانبي" },
          { en: "Adhkar and Dhikr are still on Home, and the mode button at the top still appears while a mode is on", ar: "ما زالت الأذكار والذكر في الصفحة الرئيسية، وما زال زر الوضع في الأعلى يظهر ما دام أحد الأوضاع مفعّلًا" },
          { en: "Bookmarks and old links to these pages still work, and nothing you saved was changed", ar: "ما زالت الإشارات المرجعية والروابط القديمة لهذه الصفحات تعمل، ولم يتغير شيء مما حفظته" },
        ] },
      ],
    },
    {
      v: "3.0.6", date: "2026-11-30",
      en: "How did you hear about us?", ar: "كيف سمعت عنا؟",
      den: "New to SalaamStreet? We ask once — on a new device, or when you create an account — how you heard about us. One tap, or skip. Only the answer is counted, nothing that identifies you.",
      dar: "جديد على SalaamStreet؟ نسألك مرة واحدة — على جهاز جديد أو عند إنشاء حساب — كيف سمعت عنا. نقرة واحدة، أو تخطٍّ. تُحسب الإجابة فقط، ولا شيء يدل عليك.",
      groups: [
        { en: "Welcome", ar: "ترحيب", items: [
          { en: "A one-time question on a new device, after you've had a moment with the app (not the second it opens), and when you create an account — unless you already answered", ar: "سؤال لمرة واحدة على جهاز جديد، بعد أن تتعرّف على التطبيق قليلًا (لا لحظة فتحه)، وعند إنشاء حساب — إلا إن كنت قد أجبت من قبل" },
          { en: "Answer with one tap (search, a friend, your mosque or MSA, social media, the App Store, AI…) or skip — you won't be asked again", ar: "أجب بنقرة واحدة (البحث، صديق، مسجدك أو الرابطة، مواقع التواصل، متجر التطبيقات، الذكاء الاصطناعي…) أو تخطَّ — لن نسألك مرة أخرى" },
        ] },
        { en: "Privacy", ar: "الخصوصية", items: [
          { en: "Only the day and the answer are counted — no identifier, IP address or device details. A new account is only marked as asked, never with what it said", ar: "يُحسب اليوم والإجابة فقط — دون أي معرّف أو عنوان IP أو تفاصيل عن الجهاز. ويُعلَّم الحساب الجديد بأنه سُئل فقط، دون إجابته" },
        ] },
        { en: "For admins", ar: "للمشرفين", items: [
          { en: "Admin Panel → Analytics: \"How people heard about us\" — each answer's share, the last 7 and 30 days, new devices vs sign-ups, and how many skipped", ar: "لوحة الإدارة ← الإحصاءات: «كيف سمع الناس عنا» — نصيب كل إجابة، وآخر 7 و30 يومًا، والأجهزة الجديدة مقابل الحسابات الجديدة، وعدد من تخطّى" },
        ] },
      ],
    },
    {
      v: "3.0.5", date: "2026-10-29",
      en: "Analytics for admins", ar: "إحصاءات للمشرفين",
      den: "The Admin Panel has a new Analytics tab — guests, growth and how SalaamStreet is used — and a shorter Overview. To count guests, the app now adds 1 to an anonymous daily count of visits: no identifiers, and not at all with Do Not Track on.",
      dar: "في لوحة الإدارة تبويب جديد للإحصاءات — الزوار والنمو وكيف يُستخدم SalaamStreet — ونظرة عامة أقصر. ولعدّ الزوار، يضيف التطبيق الآن 1 إلى عدد يومي مجهول للزيارات: بلا أي معرّفات، ولا يُعدّ جهازك إطلاقًا إن فعّلت «عدم التتبع».",
      groups: [
        { en: "Privacy", ar: "الخصوصية", items: [
          { en: "Each day, the first time SalaamStreet opens, your device adds 1 to an anonymous count of visits — only the day and the total are kept", ar: "في كل يوم، أول مرة يُفتح فيها SalaamStreet، يضيف جهازك 1 إلى عدد مجهول للزيارات — ولا يُحفظ إلا اليوم والمجموع" },
          { en: "No identifier, IP address or device details are sent or kept, and devices with Do Not Track or Global Privacy Control aren't counted", ar: "لا يُرسَل ولا يُحفظ أي معرّف أو عنوان IP أو تفاصيل عن الجهاز، ولا تُعدّ الأجهزة التي فعّلت «عدم التتبع» أو «التحكم العام في الخصوصية»" },
        ] },
        { en: "Lighter on the server", ar: "أخف على الخادم", items: [
          { en: "Search engines and AI crawlers no longer make SalaamStreet call its server — they had used up the free plan's monthly data allowance", ar: "لم تعد محركات البحث وزواحف الذكاء الاصطناعي تجعل SalaamStreet يتصل بخادمه — فقد استنفدت حصة البيانات الشهرية للخطة المجانية" },
          { en: "A guest's device no longer asks for MSA announcements, which only members can see", ar: "لم يعد جهاز الزائر يطلب إعلانات الرابطة التي لا يراها إلا الأعضاء" },
        ] },
        { en: "Admin Panel", ar: "لوحة الإدارة", items: [
          { en: "A new Analytics tab, second in line: guests per day, sign-ups over 30 days, sign-in methods, languages, reminder devices by region, what people use, SalaamStreet AI and moderation", ar: "تبويب «الإحصاءات» الجديد في المرتبة الثانية: الزوار يوميًا، والتسجيلات خلال 30 يومًا، وطرق تسجيل الدخول، واللغات، وأجهزة التذكير حسب المنطقة، وما يستخدمه الناس، والمساعد الذكي، والإشراف" },
          { en: "A shorter Overview: what needs you, today's numbers (guests included), sign-ups, SalaamStreet AI and the newest accounts", ar: "نظرة عامة أقصر: ما يحتاج إليك، وأرقام اليوم (ومنها الزوار)، والتسجيلات، والمساعد الذكي، وأحدث الحسابات" },
        ] },
      ],
    },
    {
      v: "3.0.4", date: "2026-10-28",
      en: "MSA announcements for members", ar: "إعلانات الرابطة للأعضاء",
      den: "NVHS MSA announcements are now for members only. Not a member yet? Sign in with your school email, or — to see them on your personal account — ask Ibrahim Ahmed for the meeting code.",
      dar: "صارت إعلانات رابطة NVHS للأعضاء فقط. لست عضوًا بعد؟ سجّل الدخول ببريدك المدرسي، أو — لتراها على حسابك الشخصي — اطلب رمز الاجتماع من إبراهيم أحمد.",
      groups: [
        { en: "NVHS MSA", ar: "رابطة NVHS", items: [
          { en: "Announcements and their pictures are only shown to MSA members (and on members' Home)", ar: "تظهر الإعلانات وصورها لأعضاء الرابطة فقط (وفي الصفحة الرئيسية للأعضاء)" },
          { en: "On a personal account? Ask Ibrahim Ahmed for the 6-digit meeting code in person, by text or by email — each code works for 10 minutes", ar: "على حساب شخصي؟ اطلب رمز الاجتماع المكوّن من ٦ أرقام من إبراهيم أحمد شخصيًا أو برسالة أو بالبريد — كل رمز صالح ١٠ دقائق" },
          { en: "For MSA admins: the meeting code shows the time it changes (on the ten minutes), not a countdown", ar: "لمسؤولي الرابطة: يعرض رمز الاجتماع وقت تغيّره (كل عشر دقائق)، لا عدًّا تنازليًا" },
        ] },
      ],
    },
    {
      v: "3.0.3", date: "2026-10-28",
      en: "Fairer bans", ar: "حظر أكثر إنصافًا",
      den: "A banned account can now still sign in: to see why, to appeal, and to keep using everything that works without an account. Only the account's online features are off while it's banned — SalaamStreet AI, the NVHS MSA and sync.",
      dar: "صار بإمكان الحساب المحظور تسجيل الدخول: ليعرف السبب ويعترض ويواصل استخدام كل ما يعمل دون حساب. وما دام محظورًا تتوقف ميزاته عبر الإنترنت فقط — المساعد الذكي ورابطة NVHS والمزامنة.",
      groups: [
        { en: "If an account is banned", ar: "إن حُظر حساب", items: [
          { en: "You can still sign in, see the reason and appeal at any time from the red bar at the top", ar: "يمكنك تسجيل الدخول ومعرفة السبب والاعتراض في أي وقت من الشريط الأحمر أعلى الصفحة" },
          { en: "Prayer times, the Qur'an, duas and everything else that works without an account keep working", ar: "تبقى مواقيت الصلاة والقرآن والأدعية وكل ما يعمل دون حساب تعمل" },
          { en: "SalaamStreet AI, the NVHS MSA and sync are off until the ban ends or is lifted; your data stays on your device", ar: "يتوقف المساعد الذكي ورابطة NVHS والمزامنة حتى ينتهي الحظر أو يُرفع؛ وتبقى بياناتك على جهازك" },
          { en: "A ban for an offensive name or email is stricter: the app shows only the ban until it's lifted", ar: "الحظر بسبب اسم أو بريد مسيء أشد: لا يعرض التطبيق إلا الحظر حتى يُرفع" },
        ] },
      ],
    },
    {
      v: "3.0.2", date: "2026-10-28",
      en: "Community Rules", ar: "قواعد المجتمع",
      den: "SalaamStreet now has Community Rules that everyone with an account agrees to. If an account breaks them, the team can send a warning or ban it — and a banned account is told exactly why and can appeal. Bans now take effect straight away, on every device.",
      dar: "صار لـ SalaamStreet قواعد مجتمع يوافق عليها كل من لديه حساب. وإن خالفها حساب، يمكن للفريق إرسال تحذير أو حظره — ويُبلَّغ الحساب المحظور بالسبب بدقة ويمكنه الاعتراض. ويسري الحظر الآن فورًا على كل الأجهزة.",
      groups: [
        { en: "Community Rules", ar: "قواعد المجتمع", items: [
          { en: "Seven short rules, on the Terms page: respectful names, using SalaamStreet AI respectfully and for what it's for, no impersonation, appropriate MSA posts, one account per person, no hacking", ar: "سبع قواعد قصيرة في صفحة الشروط: أسماء محترمة، واستخدام المساعد الذكي باحترام وفيما وُضع له، ولا انتحال، ومنشورات لائقة في الرابطة، وحساب واحد لكل شخص، ولا اختراق" },
          { en: "Tick “I agree” before signing in; if you already have an account you'll be asked once", ar: "ضع علامة «أوافق» قبل تسجيل الدخول؛ وإن كان لديك حساب فسيُطلب منك ذلك مرة واحدة" },
        ] },
        { en: "Fair warnings and bans", ar: "تحذيرات وحظر بإنصاف", items: [
          { en: "A warning shows the rule that was broken and a message from the team", ar: "يعرض التحذير القاعدة التي خولفت ورسالة من الفريق" },
          { en: "A ban shows its reason, the team's message and when it ends — and works at once, on every device", ar: "يعرض الحظر سببه ورسالة الفريق وموعد انتهائه — ويسري فورًا على كل الأجهزة" },
          { en: "Think a ban is a mistake? Appeal it from the ban screen; the team reads every appeal and replies", ar: "تظن أن الحظر خطأ؟ اعترض عليه من شاشة الحظر؛ يقرأ الفريق كل اعتراض ويرد عليه" },
          { en: "Banned or not, prayer times, the Qur'an and everything else stay free without an account", ar: "سواء حُظرت أم لا، تبقى مواقيت الصلاة والقرآن وكل شيء آخر مجانية دون حساب" },
        ] },
        { en: "Also", ar: "وأيضًا", items: [
          { en: "Occasional notices from the team at the top of Home (you can hide them)", ar: "إشعارات من الفريق أحيانًا أعلى الصفحة الرئيسية (يمكنك إخفاؤها)" },
        ] },
      ],
    },
    {
      v: "3.0.1", date: "2026-10-28",
      en: "Keeping SalaamStreet safe", ar: "الحفاظ على أمان SalaamStreet",
      den: "Behind the scenes: a private Admin Panel lets the SalaamStreet team deal quickly with abusive accounts, on the website and in the iPhone app. Sign-ups with offensive names are caught for review, and every admin action is recorded. Nothing changes for you, and your AI conversations and synced notes stay private — the team only sees counts.",
      dar: "خلف الكواليس: لوحة إدارة خاصة تتيح لفريق SalaamStreet التعامل بسرعة مع الحسابات المسيئة، على الموقع وفي تطبيق iPhone. تُرصد التسجيلات بأسماء مسيئة لمراجعتها، ويُسجَّل كل إجراء إداري. لا يتغير شيء بالنسبة لك، وتبقى محادثاتك مع المساعد الذكي وملاحظاتك المتزامنة خاصة — يرى الفريق الأعداد فقط.",
      groups: [
        { en: "A safer community", ar: "مجتمع أكثر أمانًا", items: [
          { en: "New accounts whose email or name contains a slur are flagged for the team to review, or refused outright", ar: "تُعلَّم الحسابات الجديدة التي يحتوي بريدها أو اسمها على إهانة لمراجعة الفريق، أو تُرفض مباشرة" },
          { en: "The team can ban, sign out or remove accounts that break the rules, and pause SalaamStreet AI for someone misusing it", ar: "يمكن للفريق حظر الحسابات المخالفة أو تسجيل خروجها أو حذفها، وإيقاف المساعد الذكي مؤقتًا لمن يسيء استخدامه" },
          { en: "Every admin action is recorded, so it's clear who did what and when", ar: "يُسجَّل كل إجراء إداري، فيتضح من فعل ماذا ومتى" },
        ] },
        { en: "Your privacy", ar: "خصوصيتك", items: [
          { en: "Admins see counts only — never your AI conversations, bookmarks or notes", ar: "يرى المسؤولون الأعداد فقط — لا محادثاتك مع المساعد الذكي ولا إشاراتك المرجعية أو ملاحظاتك" },
        ] },
        { en: "iPhone app", ar: "تطبيق iPhone", items: [
          { en: "SalaamStreet AI can be reached from the iPhone app as well as the website", ar: "يمكن الوصول إلى مساعد SalaamStreet الذكي من تطبيق iPhone كما من الموقع" },
        ] },
      ],
    },
    {
      v: "3.0.0", date: "2026-10-18",
      en: "The AI update", ar: "تحديث الذكاء الاصطناعي",
      den: "SalaamStreet AI is out of beta. It now answers from the app's own Qur'an, tafsir and hadith wherever it can, shows you that text under its answer, and links every ayah it mentions. Plus follow-up suggestions, read aloud, saving a conversation and telling us when an answer helped. It's still free for everyone with an account.",
      dar: "خرج مساعد SalaamStreet الذكي من المرحلة التجريبية. صار يجيب من نصوص القرآن والتفسير والحديث في التطبيق نفسه كلما أمكن، ويعرض لك النص تحت إجابته، ويربط كل آية يذكرها. إضافة إلى أسئلة متابعة مقترحة، والقراءة بصوت عالٍ، وحفظ المحادثة، وإخبارنا إن أفادتك الإجابة. ولا يزال مجانيًا لكل من لديه حساب.",
      groups: [
        { en: "Answers built on verified text", ar: "إجابات مبنية على نصوص موثّقة", items: [
          { en: "Mention an ayah like 2:255 and its Arabic and translation from the app go with your question, so it's quoted exactly", ar: "اذكر آية مثل 2:255 فيُرسَل نصها العربي وترجمتها من التطبيق مع سؤالك لتُقتبس كما هي" },
          { en: "New /tafsir 2:255 explains Tafsir Ibn Kathir for an ayah in plain language, from the app's own tafsir text", ar: "الأمر الجديد ‎/tafsir 2:255 يشرح تفسير ابن كثير للآية بلغة بسيطة، من نص التفسير في التطبيق" },
          { en: "New /hadith nawawi 1 (or bukhari, muslim, abu dawud…) explains a hadith from the app's 10 collections, with its grading", ar: "الأمر الجديد ‎/hadith nawawi 1 (أو bukhari وmuslim وabu dawud…) يشرح حديثًا من مجموعات التطبيق العشر مع درجته" },
          { en: "“Verified text from the app” under each answer shows exactly what it was given, with a link to open it in the Qur'an or Hadith", ar: "«نص موثّق من التطبيق» تحت كل إجابة يعرض ما أُعطي بالضبط، مع رابط لفتحه في القرآن أو الحديث" },
          { en: "Ayah references in answers are links: tap one to read it in the Qur'an, then come back to your conversation", ar: "مراجع الآيات في الإجابات روابط: اضغط إحداها لقراءتها في المصحف ثم عُد إلى محادثتك" },
          { en: "In the tafsir sheet: “Ask SalaamStreet AI about this ayah”", ar: "في نافذة التفسير: «اسأل مساعد SalaamStreet الذكي عن هذه الآية»" },
        ] },
        { en: "Easier to use", ar: "استخدام أسهل", items: [
          { en: "Follow-up suggestions under the latest answer: explain it more simply, the evidence, a dua for it, or a 3-point summary", ar: "اقتراحات متابعة تحت آخر إجابة: شرح أبسط، أو الدليل، أو دعاء مناسب، أو ملخص في ثلاث نقاط" },
          { en: "Read aloud: any answer, in your device's own voice", ar: "القراءة بصوت عالٍ: أي إجابة بصوت جهازك" },
          { en: "Save: download the conversation as a text file — it's kept only on your device", ar: "حفظ: نزّل المحادثة ملفًا نصيًا — يبقى على جهازك فقط" },
          { en: "Was it helpful? Tap 👍 or 👎 — only the rating is kept, never what you asked", ar: "هل أفادتك؟ اضغط 👍 أو 👎 — يُحفظ التقييم فقط، لا ما سألت عنه" },
          { en: "Commands finish themselves: type /taf and press Tab, and the chips narrow as you type", ar: "الأوامر تكتمل تلقائيًا: اكتب ‎/taf واضغط Tab، وتضيق الاقتراحات أثناء الكتابة" },
        ] },
        { en: "Out of beta", ar: "خارج المرحلة التجريبية", items: [
          { en: "SalaamStreet AI is no longer a beta — still free for everyone with an account, with a daily allowance", ar: "لم يعد مساعد SalaamStreet الذكي تجريبيًا — ولا يزال مجانيًا لكل من لديه حساب مع عدد يومي من الأسئلة" },
          { en: "Updated Terms of Use: you'll be asked to agree once more before your next question", ar: "تحديث شروط الاستخدام: سيُطلب منك الموافقة مرة أخرى قبل سؤالك التالي" },
        ] },
      ],
    },
    {
      v: "3.0.0-beta", date: "2026-10-12",
      en: "SalaamStreet AI (Beta)", ar: "مساعد SalaamStreet الذكي (تجريبي)",
      den: "Meet SalaamStreet AI, an Islamic assistant for everyone with a free account. Ask about the Qur'an, hadith, prayer, duas and Muslim life, or use commands that work with your own bookmarks and progress. It's a beta, so answers can be wrong — always check anything important.",
      dar: "تعرّف على مساعد SalaamStreet الذكي، مساعد إسلامي لكل من لديه حساب مجاني. اسأل عن القرآن والحديث والصلاة والأدعية وحياة المسلم، أو استخدم أوامر تعمل مع إشاراتك المرجعية وتقدّمك. إنه إصدار تجريبي، فقد تخطئ الإجابات — تحقّق دائمًا من كل أمر مهم.",
      groups: [
        { en: "SalaamStreet AI (Beta)", ar: "مساعد SalaamStreet الذكي (تجريبي)", items: [
          { en: "An Islamic assistant for everyone with a free account — find it in the menu as SalaamStreet AI", ar: "مساعد إسلامي لكل من لديه حساب مجاني — تجده في القائمة باسم مساعد SalaamStreet الذكي" },
          { en: "It only answers Islamic questions, never invents verses or hadith, and points you to a scholar for rulings", ar: "لا يجيب إلا عن الأسئلة الإسلامية، ولا يخترع آيات أو أحاديث، ويحيلك إلى عالم في الفتاوى" },
          { en: "Commands: /bookmarks, /ayah 2:255, /progress, /plan, /dua, /quiz and /reflect — type /help to see them all", ar: "أوامر: ‎/bookmarks و‎/ayah 2:255 و‎/progress و‎/plan و‎/dua و‎/quiz و‎/reflect — اكتب ‎/help لرؤيتها كلها" },
          { en: "With your permission it uses your bookmarks, reading progress, prayers and dhikr to make answers personal", ar: "بإذنك يستخدم إشاراتك المرجعية وتقدّم قراءتك وصلواتك وأذكارك ليجعل الإجابات شخصية" },
        ] },
        { en: "Fair for everyone", ar: "عادل للجميع", items: [
          { en: "A free daily allowance of questions during the beta", ar: "عدد يومي مجاني من الأسئلة خلال الفترة التجريبية" },
          { en: "When lots of people are asking at once, you wait in a short line and your question is sent automatically", ar: "عندما يسأل كثيرون في وقت واحد تنتظر في صف قصير ويُرسل سؤالك تلقائيًا" },
          { en: "Your conversations aren't saved — they're gone when you leave the page", ar: "لا تُحفظ محادثاتك — تختفي عند مغادرة الصفحة" },
        ] },
      ],
    },
    {
      v: "2.11.8", date: "2026-10-10",
      en: "Steadier Qibla camera, MSA admins", ar: "كاميرا قبلة أثبت، ومشرفو الرابطة",
      den: "The Qibla camera no longer jumps or flickers, and the NVHS MSA has one list of admins who post and manage — with new tools to add students and admins.",
      dar: "لم تعد كاميرا القبلة تقفز أو ترتعش، وصار لرابطة NVHS قائمة مشرفين واحدة تنشر وتدير — مع أدوات جديدة لإضافة الطلاب والمشرفين.",
      groups: [
        { en: "Qibla camera fixes", ar: "إصلاحات كاميرا القبلة", items: [
          { en: "On iPhone, holding the phone upright no longer makes the direction swing round or spin", ar: "على iPhone لم يعد حمل الهاتف عموديًا يجعل الاتجاه يدور أو ينقلب" },
          { en: "No more flicker: the turn instruction, the Kaaba marker, the arrow and “Raise your phone” only change when the change is real", ar: "لا ارتعاش بعد الآن: تعليمات الدوران وعلامة الكعبة والسهم و«ارفع هاتفك» لا تتغير إلا عند تغيّر حقيقي" },
          { en: "Opening camera mode from a link or after a reload now shows the Qibla on the heading strip and its degrees", ar: "فتح وضع الكاميرا من رابط أو بعد إعادة التحميل يُظهر الآن القبلة على شريط الاتجاه ودرجاتها" },
          { en: "The camera tells you when the compass needs calibrating", ar: "تخبرك الكاميرا عندما تحتاج البوصلة إلى معايرة" },
        ] },
        { en: "NVHS MSA admins", ar: "مشرفو رابطة NVHS", items: [
          { en: "Only MSA admins can post announcements — and admins manage members too", ar: "لا ينشر الإعلانات إلا مشرفو الرابطة — والمشرفون يديرون الأعضاء أيضًا" },
          { en: "Admins add and remove other admins by email on the Manage page", ar: "يضيف المشرفون مشرفين آخرين ويزيلونهم بالبريد من صفحة الإدارة" },
          { en: "Add a student by name, with the email they sign in with — they're a member as soon as they sign in", ar: "أضف طالبًا باسمه وبالبريد الذي يسجّل به — يصبح عضوًا فور تسجيل الدخول" },
        ] },
        { en: "A better Manage page", ar: "صفحة إدارة أفضل", items: [
          { en: "“Approve all on the list”: everyone waiting whose name is on the MSA's list, in one tap", ar: "«وافق على من في القائمة»: كل من ينتظر واسمه في قائمة الرابطة، بلمسة واحدة" },
          { en: "New announcement right from Manage, who joined this week, and the list as a spreadsheet (CSV)", ar: "إعلان جديد من صفحة الإدارة مباشرة، ومن انضم هذا الأسبوع، والقائمة كجدول (CSV)" },
          { en: "Filter the list by Joined / Not yet, search by name or email, and take a name off the list", ar: "صفِّ القائمة حسب «انضموا» و«لم ينضموا بعد»، وابحث بالاسم أو البريد، وأزل اسمًا من القائمة" },
        ] },
      ],
    },
    {
      v: "2.11.7", date: "2026-10-10",
      en: "NVHS MSA: join with your school email", ar: "رابطة NVHS: انضم ببريد المدرسة",
      den: "NVHS students on the MSA's list sign in with their school email and are accepted automatically — and managing the MSA is simpler.",
      dar: "يسجّل طلاب NVHS المدرجون في قائمة الرابطة الدخول ببريد المدرسة ويُقبلون تلقائيًا — وصارت إدارة الرابطة أسهل.",
      groups: [
        { en: "Join with your school email", ar: "انضم ببريد المدرسة", items: [
          { en: "Sign in with your school email (…@k12.ipsd.org) using the emailed code — not Google — and if you're on the MSA's list you're a member straight away", ar: "سجّل الدخول ببريد المدرسة (…@k12.ipsd.org) بالرمز المرسل — لا عبر Google — وإن كنت في قائمة الرابطة تصبح عضوًا فورًا" },
          { en: "The MSA page explains it step by step, and one tap switches a personal account to your school email", ar: "تشرح صفحة الرابطة ذلك خطوة بخطوة، ولمسة واحدة تنقلك من حسابك الشخصي إلى بريد المدرسة" },
          { en: "Your school account owns your name: if someone else claimed it first, they're flagged", ar: "حساب المدرسة هو صاحب اسمك: إن ادّعاه غيرك قبلك فيُعلَّم طلبه" },
          { en: "The meeting code and requests still work for anyone not on the list", ar: "ما زال رمز الاجتماع والطلبات متاحين لمن ليس في القائمة" },
        ] },
        { en: "Simpler to manage", ar: "إدارة أبسط", items: [
          { en: "The Manage page shows members, who's waiting, and how much of the list has joined at a glance", ar: "تعرض صفحة الإدارة الأعضاء ومن ينتظر ونسبة من انضم من القائمة بنظرة واحدة" },
          { en: "Only what needs you is at the top; the meeting code opens when you need it", ar: "ما يحتاجك فقط في الأعلى؛ ورمز الاجتماع يُفتح عند الحاجة" },
          { en: "The whole list with \u201cJoined\u201d or \u201cNot joined yet\u201d next to each name, a search box, and one-tap remove", ar: "القائمة كاملة مع «انضم» أو «لم ينضم بعد» بجانب كل اسم، ومربع بحث، وإزالة بلمسة" },
          { en: "Teachers and MSA exec will be able to help manage this in a future update", ar: "سيتمكن المعلمون وقادة الرابطة من المساعدة في الإدارة في تحديث قادم" },
        ] },
        { en: "Fixes", ar: "إصلاحات", items: [
          { en: "Continue with Google now always asks which account to use, instead of signing in with the last one", ar: "صار «المتابعة مع Google» يسأل دائمًا عن الحساب بدل الدخول بآخر حساب" },
        ] },
      ],
    },
    {
      v: "2.11.6", date: "2026-10-09",
      en: "NVHS MSA members", ar: "أعضاء رابطة NVHS",
      den: "Join the NVHS MSA in the app — with the code shown at a meeting, or by asking — and see members-only announcements.",
      dar: "انضم إلى رابطة NVHS من التطبيق — برمز يُعرض في الاجتماع أو بطلب — وشاهد الإعلانات الخاصة بالأعضاء.",
      groups: [
        { en: "Join the MSA", ar: "انضم إلى الرابطة", items: [
          { en: "\u201cJoin the NVHS MSA\u201d on the MSA page: type your first and last name, plus the meeting code if you're at a meeting", ar: "«انضم إلى رابطة NVHS» في صفحة الرابطة: اكتب اسمك الأول واسم العائلة، ورمز الاجتماع إن كنت فيه" },
          { en: "The meeting code is 6 digits and changes every 10 minutes, so it only works if you're in the room — enter it and you're in straight away", ar: "رمز الاجتماع ٦ أرقام ويتغير كل ١٠ دقائق، فلا يصلح إلا لمن في القاعة — أدخله وتنضم فورًا" },
          { en: "No code? Send your name and the MSA's approver checks it against the member list", ar: "لا رمز؟ أرسل اسمك ويطابقه المسؤول مع قائمة الأعضاء" },
          { en: "One account per name: if a name already belongs to a member, the request is flagged and you're asked to see Ibrahim in person", ar: "حساب واحد لكل اسم: إن كان الاسم مسجّلًا لعضو، يُعلَّم الطلب ويُطلب منك مقابلة إبراهيم شخصيًا" },
          { en: "Posters can mark an announcement \u201cMembers only\u201d — for rooms, times and photos; nobody else receives it", ar: "يمكن للناشرين جعل الإعلان «للأعضاء فقط» — للقاعات والأوقات والصور؛ ولا يصل إلى غيرهم" },
          { en: "Membership lasts until the end of the school year (1 July); everyone re-joins in the fall", ar: "تستمر العضوية حتى نهاية العام الدراسي (١ يوليو)؛ ويعيد الجميع الانضمام في الخريف" },
        ] },
        { en: "For the MSA's approver", ar: "لمسؤول الرابطة", items: [
          { en: "A Manage page with the live meeting code and a countdown to the next one", ar: "صفحة إدارة فيها رمز الاجتماع المباشر وعدّ تنازلي للرمز التالي" },
          { en: "Requests with \u201cOn the roster\u201d or \u201cNot on the roster\u201d and the account that asked; approve, deny or remove in one tap; flagged ones first", ar: "الطلبات مع «في القائمة» أو «ليس في القائمة» والحساب الذي طلب؛ موافقة أو رفض أو إزالة بلمسة؛ والمُعلَّمة أولًا" },
          { en: "Paste the roster from Google Classroom; it's kept only in the private database, never in the app's code", ar: "الصق القائمة من Google Classroom؛ تُحفظ في قاعدة البيانات الخاصة فقط، لا في كود التطبيق" },
        ] },
      ],
    },
    {
      v: "2.11.5", date: "2026-10-09",
      en: "Modes, made useful", ar: "أوضاع أنفع",
      den: "Each mode now answers one question the moment you open the app — and switching takes one tap.",
      dar: "صار كل وضع يجيب عن سؤال واحد بمجرد فتح التطبيق — والتبديل بلمسة واحدة.",
      groups: [
        { en: "Every mode has a point", ar: "لكل وضع فائدة واضحة", items: [
          { en: "Travel Mode tells you how to pray: Dhuhr, Asr and Isha as 2 rak'ahs, and when you may combine — with sources, right in the prayer card on Home", ar: "وضع السفر يخبرك كيف تصلي: الظهر والعصر والعشاء ركعتين، ومتى يجوز الجمع — مع الأدلة، داخل بطاقة الصلاة في الرئيسية" },
          { en: "Travel Mode: set the day you're coming home; after it, Home asks once and \u201cI'm home\u201d switches the mode off and your prayer times back to home", ar: "وضع السفر: حدّد يوم عودتك؛ بعده تسألك الرئيسية مرة واحدة، و«عدتُ إلى البيت» يوقف الوضع ويعيد مواقيت مدينتك" },
          { en: "Mosque Mode: one big \u201cI'm at the mosque\u201d button turns on Quiet Mode for an hour, and it ends by itself", ar: "وضع المسجد: زر كبير «أنا في المسجد» يشغّل الوضع الهادئ لساعة، وينتهي من تلقاء نفسه" },
          { en: "Hajj & Umrah Mode: your next step on Home, and a round counter for tawaf and sa'i that says where each round goes", ar: "وضع الحج والعمرة: خطوتك التالية في الرئيسية، وعدّاد لأشواط الطواف والسعي يبيّن اتجاه كل شوط" },
        ] },
        { en: "Cleaner and easier", ar: "أنظف وأسهل", items: [
          { en: "No more box of grey tiles above Home: the mode's answer sits inside the prayer card, and Home gets shorter", ar: "لا مزيد من المربعات الرمادية أعلى الرئيسية: إجابة الوضع داخل بطاقة الصلاة، والرئيسية أقصر" },
          { en: "Tap the mode badge in the top bar to switch modes without leaving the page", ar: "المس شارة الوضع في الشريط العلوي لتبديل الوضع دون مغادرة الصفحة" },
          { en: "A simpler mode picker: one row per mode, one tap, and a line saying what each is for", ar: "منتقي أوضاع أبسط: سطر لكل وضع، ولمسة واحدة، وجملة توضح فائدة كل وضع" },
          { en: "The app's own icons and a colour for each mode, instead of emoji", ar: "أيقونات التطبيق ولون لكل وضع بدل الرموز التعبيرية" },
          { en: "Kids Mode is set up from the Family page (linked from Modes), since it belongs to a child's device", ar: "يُعدّ وضع الأطفال من صفحة العائلة (برابط من الأوضاع)، لأنه يخص جهاز الطفل" },
        ] },
        { en: "Fixes", ar: "إصلاحات", items: [
          { en: "If your location can't be found, Travel Mode and Mosque Mode say so instead of loading forever", ar: "إذا تعذّر تحديد موقعك، يوضح وضعا السفر والمسجد ذلك بدل التحميل بلا نهاية" },
          { en: "On a Friday afternoon, Mosque Mode shows next Friday's Jumu'ah, not today's", ar: "بعد ظهر الجمعة يعرض وضع المسجد جمعة الأسبوع القادم لا جمعة اليوم" },
          { en: "Long Names of Allah no longer push the Name of the day card off the edge of small phones", ar: "لم تعد أسماء الله الطويلة تدفع بطاقة اسم اليوم خارج حافة الهواتف الصغيرة" },
        ] },
      ],
    },
    {
      v: "2.11.0", date: "2026-10-09",
      en: "NVHS MSA", ar: "رابطة الطلاب المسلمين في NVHS",
      den: "A home for the Neuqua Valley High School Muslim Student Association: its announcements, with pictures, for everyone.",
      dar: "مكان لرابطة الطلاب المسلمين في مدرسة نيوكوا فالي الثانوية: إعلاناتها بالصور للجميع.",
      groups: [
        { en: "New: NVHS MSA", ar: "جديد: رابطة NVHS", items: [
          { en: "An NVHS MSA page in the menu and sidebar with the club's announcements — no account needed to read them", ar: "صفحة لرابطة NVHS في القائمة والشريط الجانبي فيها إعلانات الرابطة — دون حاجة إلى حساب لقراءتها" },
          { en: "Each announcement can have a picture; long ones fold with \u201cRead more\u201d, and web links can be tapped", ar: "يمكن أن يكون لكل إعلان صورة؛ وتُطوى الإعلانات الطويلة مع «اقرأ المزيد»، والروابط قابلة للنقر" },
          { en: "Important announcements also appear as one slim card on everyone's Home, which you can hide", ar: "تظهر الإعلانات المهمة أيضًا كبطاقة صغيرة في رئيسية الجميع، ويمكنك إخفاؤها" },
          { en: "The MSA's posters sign in to post, edit, pin and delete — with a title, text and a photo, and an end date so old posts disappear", ar: "ينشر منسقو الرابطة بعد تسجيل الدخول ويعدّلون ويثبّتون ويحذفون — بعنوان ونص وصورة وتاريخ انتهاء لتختفي الإعلانات القديمة" },
          { en: "Only the MSA's own accounts can post, and the server checks it every time; photos are shrunk and their location data removed before upload", ar: "لا ينشر إلا حسابات الرابطة نفسها، ويتحقق الخادم من ذلك في كل مرة؛ وتُصغّر الصور وتُزال منها بيانات الموقع قبل الرفع" },
          { en: "Works offline with the last announcements loaded; Kids Mode never shows them", ar: "تعمل دون اتصال بآخر الإعلانات المحمّلة؛ ولا تظهر أبدًا في وضع الأطفال" },
        ] },
      ],
    },
    {
      v: "2.10.0", date: "2026-10-08",
      en: "Modes", ar: "الأوضاع",
      den: "A new way to experience SalaamStreet: five Modes that put the right tools first for what you're doing — at home, travelling, learning as a child, on Hajj or Umrah, or at the mosque.",
      dar: "طريقة جديدة لاستخدام سلام ستريت: خمسة أوضاع تقدّم الأدوات المناسبة لما تفعله — في البيت، أو في السفر، أو تعلّم الأطفال، أو في الحج والعمرة، أو في المسجد.",
      groups: [
        { en: "New: Modes", ar: "جديد: الأوضاع", items: [
          { en: "Choose Your Mode — Normal, Travel, Kids, Hajj & Umrah and Mosque — from your Account page, the menu or the sidebar", ar: "اختر وضعك — عادي، سفر، أطفال، حج وعمرة، مسجد — من صفحة حسابك أو القائمة أو الشريط الجانبي" },
          { en: "Each mode puts its own dashboard at the top of Home and reorders your quick links; switching back to Normal restores everything, and nothing is ever deleted", ar: "لكل وضع لوحته أعلى الرئيسية وترتيبه للاختصارات، والرجوع إلى الوضع العادي يعيد كل شيء ولا يُحذف شيء" },
          { en: "Your mode is remembered after a refresh or restart, and syncs across your devices when you're signed in; guests keep it on the device and bring it with them when they sign up", ar: "يُحفظ وضعك بعد التحديث أو إعادة التشغيل، ويُزامن بين أجهزتك عند تسجيل الدخول، ويبقى على الجهاز للزائر وينتقل معه عند التسجيل" },
          { en: "A small mode badge in the top bar opens the mode picker; gentle, dismissible suggestions (at most one per visit) offer a mode on the Mosques, Calendar and travel-dua pages", ar: "شارة صغيرة في الشريط العلوي تفتح منتقي الأوضاع، واقتراحات لطيفة قابلة للإغلاق (مرة على الأكثر في الزيارة) في صفحات المساجد والتقويم وأدعية السفر" },
        ] },
        { en: "Kids Mode and Family", ar: "وضع الأطفال والعائلة", items: [
          { en: "A parent-managed Kids Mode: add several children (first name or nickname, age range and avatar only) and choose what each can use", ar: "وضع أطفال يديره الوالدان: أضف عدة أطفال (الاسم الأول أو اسم التدليل والعمر والصورة الرمزية فقط) واختر ما يستخدمه كل منهم" },
          { en: "Children never get the parent's password: a device is connected to one child with a one-time code, or by the parent on their own device, and a grown-up PIN is needed to leave", ar: "لا يحصل الطفل على كلمة مرور الوالد: يُربط الجهاز بطفل واحد برمز لمرة واحدة أو من جهاز الوالد، ويلزم رمز الكبار للخروج" },
          { en: "Learn prayer and wudu, read and listen to short surahs, everyday duas, stories of the Prophets, Names of Allah, good manners, pillars and history — every lesson with its source", ar: "تعلّم الصلاة والوضوء، واقرأ واستمع إلى السور القصيرة، والأدعية اليومية، وقصص الأنبياء، وأسماء الله، والآداب، والأركان، والتاريخ — مع مصدر كل درس" },
          { en: "Quizzes, put-the-steps-in-order activities, flashcards, a daily learning card and gentle achievements — saved for each child separately, never a competition", ar: "اختبارات وأنشطة ترتيب الخطوات وبطاقات وبطاقة تعلّم يومية وإنجازات لطيفة — تُحفظ لكل طفل على حدة ولا تنافس فيها" },
          { en: "A Family page for parents: each child's real progress, achievements and devices; restrictions enforced by the server; reset progress or remove a child and all their data", ar: "صفحة العائلة للوالدين: تقدّم كل طفل الحقيقي وإنجازاته وأجهزته، وقيود يفرضها الخادم، وإعادة ضبط التقدّم أو حذف الطفل وكل بياناته" },
        ] },
        { en: "Travel Mode", ar: "وضع السفر", items: [
          { en: "Prayer times with a countdown, the Qibla and the Hijri date wherever you are — with or without location permission", ar: "مواقيت الصلاة مع العد التنازلي والقبلة والتاريخ الهجري حيثما كنت — بإذن الموقع أو دونه" },
          { en: "A destination with its own prayer times and Qibla, saved places, and one tap to use a place for prayer times app-wide (and back home again)", ar: "وجهة بمواقيتها وقبلتها، وأماكن محفوظة، ولمسة واحدة لاعتماد مكان لمواقيت التطبيق كله (والعودة إلى مدينتك)" },
          { en: "Travel duas, a four-part travel checklist, and sourced guidance on shortening and combining prayers that sets out where the schools differ", ar: "أدعية السفر، وقائمة سفر من أربعة أقسام، وإرشاد موثّق في القصر والجمع يبيّن مواضع الخلاف بين المذاهب" },
        ] },
        { en: "Hajj & Umrah Mode", ar: "وضع الحج والعمرة", items: [
          { en: "Step-by-step Umrah (7 steps) and Hajj (11 steps, 8–13 Dhul-Hijjah) guides with sources, the duas for each step, and notes where scholars differ", ar: "دليل العمرة (٧ خطوات) والحج (١١ خطوة، من ٨ إلى ١٣ ذي الحجة) خطوة بخطوة مع المصادر وأدعية كل خطوة ومواضع الخلاف" },
          { en: "Mark steps done, see where you are and what's next, resume where you left off, and start over for a new pilgrimage; a packing and preparation checklist", ar: "علّم الخطوات المكتملة، واعرف أين أنت وما التالي، وتابع من حيث توقفت، وابدأ من جديد لنسك جديد، مع قائمة تجهيز واستعداد" },
        ] },
        { en: "Mosque Mode", ar: "وضع المسجد", items: [
          { en: "Choose your mosque near you or by searching an area, save favourites, and see its prayer times, next Friday and Qibla", ar: "اختر مسجدك قريبًا منك أو بالبحث في منطقة، واحفظ المفضلة، واعرض مواقيته والجمعة القادمة والقبلة" },
          { en: "Honest data: details come from OpenStreetMap and are labelled as such; times are calculated start times, not the mosque's iqamah; you can note a Jumu'ah time for yourself", ar: "بيانات صادقة: التفاصيل من OpenStreetMap وموسومة بذلك، والمواقيت أوقات دخول محسوبة لا أوقات الإقامة، ويمكنك تدوين وقت الجمعة لنفسك" },
          { en: "Optional Quiet Mode: no animations, fewer cards, and no non-prayer reminders or sounds from SalaamStreet while you're there", ar: "وضع هادئ اختياري: بلا حركة وبطاقات أقل وبلا تذكيرات أو أصوات غير الصلاة من سلام ستريت أثناء وجودك" },
        ] },
        { en: "Improvements", ar: "تحسينات", items: [
          { en: "Everything in Modes works on phones, tablets and desktops, in light and dark themes, in all seven interface languages, with keyboard and screen-reader support", ar: "كل ما في الأوضاع يعمل على الهواتف والأجهزة اللوحية والحواسيب، بالسمة الفاتحة والداكنة، وبلغات الواجهة السبع، مع دعم لوحة المفاتيح وقارئ الشاشة" },
          { en: "Mode pages load only when opened, and keep working offline once visited", ar: "صفحات الأوضاع لا تُحمّل إلا عند فتحها، وتعمل دون اتصال بعد زيارتها" },
          { en: "The mosque finder now also shows a mosque's website and phone when OpenStreetMap has them", ar: "صار الباحث عن المساجد يعرض موقع المسجد وهاتفه إن توفّرا في OpenStreetMap" },
        ] },
      ],
    },
    {
      v: "2.9.5", date: "2026-10-06",
      en: "More Stories, and a cleaner app", ar: "قصص أكثر وتطبيق أنظف",
      den: "Eleven new stories beyond the Prophets, a clear Play/Pause to listen to a whole story, and a tidier, less cluttered app.",
      dar: "إحدى عشرة قصة جديدة غير قصص الأنبياء، وزر تشغيل/إيقاف واضح للاستماع إلى القصة كاملة، وتطبيق أكثر ترتيبًا.",
      groups: [
        { en: "Stories", ar: "القصص", items: [
          { en: "11 new stories — now 17 in four groups: the Prophets, Stories from the Qur'an, the Prophet ﷺ and his Companions, and Stories the Prophet ﷺ told", ar: "١١ قصة جديدة — صارت ١٧ في أربع مجموعات: الأنبياء، وقصص من القرآن، والنبي ﷺ وأصحابه، وقصص حدّث بها النبي ﷺ" },
          { en: "New: Maryam, the People of the Cave, Luqman's advice, the Owners of the Garden, the Year of the Elephant, Khadijah, the Hijrah, Bilal, the Three Men in the Cave, Water for a Thirsty Dog, and the Man Who Never Gave Up on Repentance", ar: "جديد: مريم، وأصحاب الكهف، ووصية لقمان، وأصحاب الجنة، وعام الفيل، وخديجة، والهجرة، وبلال، والثلاثة في الغار، وسقيا الكلب، وقاتل المئة" },
          { en: "A big, clear Play / Pause button: listen to a whole story — each ayah is recited and the story moves on by itself", ar: "زر تشغيل/إيقاف كبير وواضح: استمع إلى القصة كاملة — تُتلى كل آية وتنتقل القصة وحدها" },
          { en: "Stories have moved off the Home screen — find them in the menu", ar: "نُقلت القصص من الشاشة الرئيسية — تجدها في القائمة" },
        ] },
        { en: "A cleaner app", ar: "تطبيق أنظف", items: [
          { en: "Removed the MSA preview tab until MSA tools are ready (still planned for a future update)", ar: "أُزيل تبويب معاينة الرابطة حتى تجهز أدواتها (ما زالت مخطّطة لتحديث قادم)" },
          { en: "The “new version is ready” bar only appears when there really is a newer version", ar: "شريط «إصدار جديد جاهز» لا يظهر إلا عند وجود إصدار أحدث فعلًا" },
          { en: "Layout fixes on the Stories page and in the story viewer", ar: "إصلاحات في تخطيط صفحة القصص وعارضها" },
        ] },
      ],
    },
    {
      v: "2.9.0", date: "2026-10-06",
      en: "SalaamStreet Stories", ar: "قصص سلام ستريت",
      den: "Stories of the Prophets in short tap-through slides — told only from the Qur'an and authentic hadith, with the source on every part.",
      dar: "قصص الأنبياء في شرائح قصيرة تتنقّل بينها باللمس — من القرآن والسنة الصحيحة فقط، مع المصدر في كل جزء.",
      items: [
        { en: "New: SalaamStreet Stories — the stories of Adam, Nuh, Ibrahim, Yusuf, Musa and Yunus", ar: "جديد: قصص سلام ستريت — قصص آدم ونوح وإبراهيم ويوسف وموسى ويونس" },
        { en: "Every part shows the Qur'an's own words in Arabic with the translation, straight from the Qur'an reader's source, and you can listen to each ayah", ar: "كل جزء يعرض كلمات القرآن نفسها بالعربية مع الترجمة من مصدر قارئ القرآن مباشرة، ويمكنك الاستماع إلى كل آية" },
        { en: "Each story ends with its lesson, and any part can be shared as an image", ar: "تنتهي كل قصة بعبرتها، ويمكن مشاركة أي جزء كصورة" },
        { en: "“Today”: the Ayah, Name, Dua and Hadith of the day as one short story", ar: "«اليوم»: آية واسم ودعاء وحديث اليوم في قصة قصيرة واحدة" },
        { en: "Story circles at the top of Home; tap or swipe through, and your progress is saved", ar: "دوائر القصص أعلى الرئيسية؛ تنقّل باللمس أو السحب، ويُحفظ تقدّمك" },
      ],
    },
    {
      v: "2.8.0", date: "2026-10-05",
      en: "The SalaamStreet App", ar: "تطبيق سلام ستريت",
      den: "Made for everyone who keeps SalaamStreet on their phone, tablet or computer: smarter reminders, a daily Qur'an goal, prayer times with no internet, and a simpler Qibla.",
      dar: "صُمّم لكل من يبقي سلام ستريت على هاتفه أو جهازه اللوحي أو حاسوبه: تذكيرات أذكى، وهدف يومي للقرآن، ومواقيت صلاة دون إنترنت، وقبلة أبسط.",
      groups: [
        { en: "Prayer", ar: "الصلاة", items: [
          { en: "“Did you pray?” on the Home screen — tick the current prayer with one tap", ar: "«هل صليت؟» في الشاشة الرئيسية — سجّل الصلاة الحالية بلمسة واحدة" },
          { en: "An “I prayed” button on prayer reminders that ticks it for you", ar: "زر «صلّيت» في تذكيرات الصلاة يسجّلها لك" },
          { en: "Prayer times now work with no internet — calculated on your device when you're offline", ar: "مواقيت الصلاة تعمل الآن دون إنترنت — تُحسب على جهازك عند انقطاع الاتصال" },
          { en: "Reminders that arrive even when SalaamStreet is closed (Settings → Prayer reminders, where available)", ar: "تذكيرات تصلك حتى عندما يكون سلام ستريت مغلقًا (الإعدادات ← تذكيرات الصلاة، حيث يتوفر)" },
          { en: "Optional badge on the app icon for prayers not yet ticked today", ar: "شارة اختيارية على أيقونة التطبيق للصلوات غير المسجّلة اليوم" },
        ] },
        { en: "Qur'an & adhkar", ar: "القرآن والأذكار", items: [
          { en: "Set a daily Qur'an goal and watch it fill as you read, with an optional reminder", ar: "حدّد هدفًا يوميًا للقرآن وتابع تقدّمك أثناء القراءة، مع تذكير اختياري" },
          { en: "Morning and evening adhkar reminders", ar: "تذكير بأذكار الصباح والمساء" },
          { en: "Sleep timer for recitation (15, 30 or 60 minutes)", ar: "مؤقّت إيقاف للتلاوة (١٥ أو ٣٠ أو ٦٠ دقيقة)" },
          { en: "The screen stays on while you read, follow adhkar or count dhikr", ar: "تبقى الشاشة مضاءة أثناء القراءة والأذكار والذكر" },
        ] },
        { en: "Your week", ar: "أسبوعك", items: [
          { en: "Every Friday, a short summary of your week: prayers, ayahs read and adhkar", ar: "كل جمعة، ملخّص قصير لأسبوعك: الصلوات والآيات المقروءة والأذكار" },
        ] },
        { en: "Qibla", ar: "القبلة", items: [
          { en: "A simpler Qibla finder: one clear instruction at a time and a big “Start compass” button", ar: "باحث قبلة أبسط: تعليمة واضحة واحدة في كل مرة وزر كبير «تشغيل البوصلة»" },
          { en: "How-to and details folded away until you need them", ar: "طريقة الاستخدام والتفاصيل مطويّة حتى تحتاجها" },
        ] },
        { en: "Fixes", ar: "إصلاحات", items: [
          { en: "Fixed the white launch screen in dark mode on newer iPhones and iPads (iPhone 16 and 17, iPhone Air, iPad mini, iPad Pro) and on iPads held sideways", ar: "إصلاح شاشة البدء البيضاء في الوضع الداكن على أجهزة iPhone وiPad الأحدث (iPhone 16 و17 وiPhone Air وiPad mini وiPad Pro) وعلى iPad بالوضع الأفقي" },
          { en: "When a new version is ready, SalaamStreet asks before updating", ar: "عند توفّر إصدار جديد، يسألك سلام ستريت قبل التحديث" },
        ] },
      ],
    },
    {
      v: "2.7.0", date: "2026-10-05",
      en: "Hadith + Knowledge", ar: "الحديث والمعرفة",
      den: "Ten hadith collections with every grading shown, a new Knowledge tab, and a calmer, less crowded app.",
      dar: "عشر مجموعات حديثية مع ذكر كل درجة، وتبويب جديد للمعرفة، وتطبيق أهدأ وأقل ازدحامًا.",
      groups: [
        { en: "Hadith", ar: "الحديث", items: [
          { en: "Six new collections: Sunan Abu Dawud, Jami' at-Tirmidhi, Sunan an-Nasa'i, Sunan Ibn Majah, Muwatta Malik and the 40 Hadith of Shah Waliullah — ten in all", ar: "ست مجموعات جديدة: سنن أبي داود وجامع الترمذي وسنن النسائي وسنن ابن ماجه وموطأ مالك وأربعون الدهلوي — عشر مجموعات في المجموع" },
          { en: "Jump straight to any book (chapter) of Bukhari, Muslim, the Sunan and the Muwatta, and see which book you're reading", ar: "انتقل مباشرة إلى أي كتاب في البخاري ومسلم والسنن والموطأ، واعرف الكتاب الذي تقرأ فيه" },
          { en: "Every scholar's grading is shown — the first on the card, the rest one tap away — with weak grades clearly marked", ar: "تظهر أحكام العلماء كلها — الأول على البطاقة والبقية بلمسة — مع تمييز الضعيف بوضوح" },
          { en: "Hadith of the day from An-Nawawi's Forty, and each collection now names its compiler", ar: "حديث اليوم من الأربعين النووية، وكل مجموعة تذكر الآن جامعها" },
        ] },
        { en: "Knowledge", ar: "المعرفة", items: [
          { en: "New Knowledge tab: the five pillars of Islam, the six articles of faith and ihsan, each with its source", ar: "تبويب جديد للمعرفة: أركان الإسلام الخمسة وأركان الإيمان الستة والإحسان، مع مصدر كل منها" },
          { en: "Understanding hadith: short explanations of sahih, hasan, da'if, isnad and the other terms you see in gradings", ar: "فهم الحديث: شرح موجز للصحيح والحسن والضعيف والإسناد وغيرها من المصطلحات التي تراها في الأحكام" },
        ] },
        { en: "A calmer app", ar: "تطبيق أهدأ", items: [
          { en: "Hadith collections are now short, grouped lists instead of big cards", ar: "مجموعات الحديث أصبحت قوائم قصيرة مجمّعة بدل البطاقات الكبيرة" },
          { en: "Home: your shortcuts (prayers today, adhkar, Qur'an, dhikr streak) sit together in one card", ar: "الرئيسية: اختصاراتك (صلوات اليوم والأذكار والقرآن وسلسلة الذكر) في بطاقة واحدة" },
          { en: "Settings is much shorter: Offline Qur'an has its own page, one tap away", ar: "الإعدادات أقصر بكثير: للقرآن دون اتصال صفحة خاصة على بُعد لمسة" },
        ] },
      ],
    },
    {
      v: "2.6.0", date: "2026-10-05",
      en: "Qur'an+: Offline Qur'an", ar: "القرآن+: القرآن دون اتصال",
      den: "Download the Qur'an once and read, listen and study with no internet.",
      dar: "نزّل القرآن مرة واحدة واقرأ واستمع وتدبّر دون إنترنت.",
      items: [
        { en: "New Offline Qur'an in Settings: download all 114 surahs (Arabic, your translation and transliteration) to read with no internet", ar: "جديد: القرآن دون اتصال في الإعدادات — نزّل السور الـ١١٤ (العربية وترجمتك والنقحرة) لتقرأ دون إنترنت" },
        { en: "Add more translations for offline reading, each shown with its size", ar: "أضف ترجمات أخرى للقراءة دون اتصال، مع حجم كل منها" },
        { en: "Download recitation for one surah or all of them, and listen offline — even continuous play into the next surah", ar: "نزّل التلاوة لسورة واحدة أو للسور كلها واستمع دون اتصال — حتى مع التشغيل المتواصل إلى السورة التالية" },
        { en: "Download Tafsir Ibn Kathir for offline study", ar: "نزّل تفسير ابن كثير للدراسة دون اتصال" },
        { en: "Downloads pause, resume and carry on by themselves after a lost connection or a closed tab, with progress, sizes and clear messages", ar: "التنزيلات تتوقف وتُستأنف وتكمل وحدها بعد انقطاع الاتصال أو إغلاق الصفحة، مع التقدّم والأحجام ورسائل واضحة" },
        { en: "See the storage used and remove any download, or all of them; downloads stay on your device and are never synced", ar: "اعرف المساحة المستخدمة واحذف أي تنزيل أو كلها؛ تبقى التنزيلات على جهازك ولا تُزامَن أبدًا" },
        { en: "Ready for a downloadable Qur'an PDF with a built-in offline viewer (shown once the file is available)", ar: "جاهز لملف قرآن PDF قابل للتنزيل مع عارض مدمج يعمل دون اتصال (يظهر عند توفّر الملف)" },
      ],
    },
    {
      v: "2.5.8", date: "2026-10-05",
      en: "SalaamStreet at a glance", ar: "سلام ستريت في لمحة",
      items: [
        { en: "New “SalaamStreet at a glance” page: quick facts about the app and answers to common questions", ar: "صفحة جديدة «سلام ستريت في لمحة»: معلومات سريعة عن التطبيق وإجابات عن الأسئلة الشائعة" },
        { en: "Our story now names Ibrahim's father, Aquil, who builds SalaamStreet with him", ar: "قصتنا تذكر الآن والد إبراهيم، عقيل، الذي يبني سلام ستريت معه" },
        { en: "Easier for search engines and AI assistants to understand SalaamStreet correctly", ar: "أسهل على محركات البحث والمساعدات الذكية فهم سلام ستريت بشكل صحيح" },
      ],
    },
    {
      v: "2.5.7", date: "2026-10-05",
      en: "Camera, launch screen & search fixes", ar: "إصلاحات الكاميرا وشاشة البدء والبحث",
      items: [
        { en: "Qibla Camera Mode: the camera now comes back on its own when you return to the app — no more black screen", ar: "وضع الكاميرا للقبلة: تعود الكاميرا تلقائيًا عند الرجوع إلى التطبيق — لا شاشة سوداء بعد الآن" },
        { en: "The camera never stays on in the background if you leave Camera Mode while it's starting", ar: "لا تبقى الكاميرا تعمل في الخلفية إذا غادرت وضع الكاميرا أثناء تشغيلها" },
        { en: "iPhone and iPad: the launch screen now matches light or dark mode", ar: "iPhone وiPad: شاشة البدء تطابق الآن الوضع الفاتح أو الداكن" },
        { en: "Easier to find on Google: new Qibla direction page, Qibla directions for 60 cities, and a proper logo and preview when SalaamStreet is shared", ar: "أسهل في العثور عليه عبر Google: صفحة جديدة لاتجاه القبلة، واتجاه القبلة لـ٦٠ مدينة، وشعار ومعاينة مناسبة عند مشاركة سلام ستريت" },
      ],
    },
    {
      v: "2.5.6", date: "2026-10-05",
      en: "More languages, fewer rough edges", ar: "لغات أكثر وتحسينات صغيرة",
      items: [
        { en: "Urdu, Bengali, Indonesian, Turkish and French now cover the whole app — accounts, the new Qibla, the MSA tab and the About page (drafts, pending native review)", ar: "الأردية والبنغالية والإندونيسية والتركية والفرنسية تغطي الآن التطبيق كله — الحسابات والقبلة الجديدة وتبويب الرابطة وصفحة «من نحن» (مسودات بانتظار المراجعة)" },
        { en: "The MSA tab now names our first school: the Neuqua Valley High School (NVHS) MSA", ar: "تبويب الرابطة يذكر الآن مدرستنا الأولى: رابطة مدرسة Neuqua Valley الثانوية (NVHS)" },
        { en: "Fixed the Account page being slightly too wide on small phones in some languages", ar: "إصلاح اتساع صفحة الحساب قليلًا على الهواتف الصغيرة في بعض اللغات" },
      ],
    },
    {
      v: "2.5.5", date: "2026-10-04",
      en: "Quality of Life + Bug Fixes", ar: "تحسينات الاستخدام وإصلاح الأخطاء",
      den: "A redesigned Qibla with a smoother Camera Mode, Ayah of the Day audio, and a first look at SalaamStreet for MSAs.",
      dar: "قبلة بتصميم جديد ووضع كاميرا أكثر سلاسة، وتلاوة لآية اليوم، ولمحة أولى عن سلام ستريت لروابط الطلاب المسلمين.",
      groups: [
        { en: "Qibla", ar: "القبلة", items: [
          { en: "Redesigned Qibla compass, in light and dark mode", ar: "تصميم جديد لبوصلة القبلة في الوضعين الفاتح والداكن" },
          { en: "Smoother Camera Mode — no more lag", ar: "وضع كاميرا أكثر سلاسة — دون تأخير" },
          { en: "Clear “Turn left / Turn right” guidance and a heading strip in Camera Mode", ar: "إرشاد واضح «استدر يسارًا / يمينًا» وشريط اتجاه في وضع الكاميرا" },
          { en: "Lock-on animation and a short vibration when you face the Qibla", ar: "حركة تثبيت واهتزاز قصير عندما تتجه إلى القبلة" },
        ] },
        { en: "Home", ar: "الرئيسية", items: [
          { en: "Listen to the Ayah of the Day", ar: "استمع إلى آية اليوم" },
        ] },
        { en: "MSA", ar: "رابطة الطلاب المسلمين", items: [
          { en: "New MSA tab — opening soon, starting with the Neuqua Valley High School (NVHS) MSA", ar: "تبويب جديد لرابطة الطلاب المسلمين — قريبًا، بدءًا برابطة مدرسة Neuqua Valley الثانوية (NVHS)" },
        ] },
        { en: "Accounts", ar: "الحسابات", items: [
          { en: "Continue with Google is now switched on", ar: "تفعيل تسجيل الدخول عبر Google" },
          { en: "Create an account with email and password, and reset a forgotten password", ar: "إنشاء حساب بالبريد الإلكتروني وكلمة المرور، واستعادة كلمة مرور منسية" },
        ] },
        { en: "Bug fixes", ar: "إصلاح الأخطاء", items: [
          { en: "Fixed the wrong colour flashing for a moment when the app opens", ar: "إصلاح ظهور لون خاطئ للحظة عند فتح التطبيق" },
          { en: "General bug fixes and stability improvements", ar: "إصلاحات عامة وتحسينات في الثبات" },
        ] },
      ],
    },
    {
      v: "2.5.0", date: "2026-10-04",
      en: "Accounts + Guest Mode", ar: "الحسابات ووضع الضيف",
      den: "Optional free accounts to keep your bookmarks, streaks and settings on all your devices — and everything keeps working without one in guest mode.",
      dar: "حسابات مجانية اختيارية لتبقى إشاراتك وسلاسلك وإعداداتك على كل أجهزتك — ويبقى كل شيء يعمل دونها في وضع الضيف.",
      groups: [
        { en: "Accounts", ar: "الحسابات", items: [
          { en: "Added free SalaamStreet accounts", ar: "حسابات سلام ستريت المجانية" },
          { en: "Added Apple, Google, Phone, and Email sign-in", ar: "تسجيل الدخول عبر Apple وGoogle والهاتف والبريد الإلكتروني" },
          { en: "Added cross-device synchronization", ar: "المزامنة بين الأجهزة" },
          { en: "Added synced bookmarks, streaks, settings, and Qur'an progress", ar: "مزامنة الإشارات والسلاسل والإعدادات والتقدّم في القرآن" },
          { en: "Added personalized account dashboard", ar: "لوحة شخصية لحسابك" },
          { en: "Added Continue Reading", ar: "متابعة القراءة" },
          { en: "Improved bookmark management", ar: "إدارة أفضل للإشارات" },
        ] },
        { en: "Guest Mode", ar: "وضع الضيف", items: [
          { en: "SalaamStreet can still be used without an account", ar: "يمكن استخدام سلام ستريت دون حساب" },
          { en: "No account is required for core features", ar: "لا حاجة إلى حساب للميزات الأساسية" },
          { en: "Guest data can be migrated when creating an account", ar: "تُنقل بيانات الضيف عند إنشاء حساب" },
        ] },
        { en: "Qibla", ar: "القبلة", items: [
          { en: "Fixed Qibla direction and compass issues", ar: "إصلاح اتجاه القبلة ومشكلات البوصلة" },
          { en: "Added Qibla Camera Mode", ar: "وضع الكاميرا للقبلة" },
        ] },
        { en: "Qur'an", ar: "القرآن", items: [
          { en: "Fixed Qur'an Tafsir issues", ar: "إصلاح مشكلات التفسير" },
          { en: "Improved Tafsir loading and ayah synchronization", ar: "تحسين تحميل التفسير ومطابقته للآية" },
        ] },
        { en: "UI & Stability", ar: "الواجهة والثبات", items: [
          { en: "Fixed loading screen theme mismatch", ar: "إصلاح اختلاف مظهر شاشة التحميل" },
          { en: "Improved startup theme handling", ar: "تحسين تطبيق المظهر عند البدء" },
          { en: "General bug fixes and stability improvements", ar: "إصلاحات عامة وتحسينات في الثبات" },
        ] },
      ],
    },
    {
      v: "2.4.1", date: "2026-10-04",
      en: "Polish, flexibility & UI quality", ar: "تحسينات ومرونة وجودة الواجهة",
      items: [
        { en: "The official SalaamStreet logo everywhere — app icon, browser tab, home screen, launch screens and share images", ar: "شعار سلام ستريت الرسمي في كل مكان — أيقونة التطبيق والمتصفح والشاشة الرئيسية وشاشات البدء وصور المشاركة" },
        { en: "Choose miles or kilometres, 12- or 24-hour time, and your own dhikr targets", ar: "اختر الأميال أو الكيلومترات، وصيغة ١٢ أو ٢٤ ساعة، وأهداف الذكر الخاصة بك" },
        { en: "Optional Imsak, midnight and last-third times, and keep playing into the next surah", ar: "أوقات اختيارية للإمساك ومنتصف الليل والثلث الأخير، ومتابعة التشغيل إلى السورة التالية" },
        { en: "A clearer Updates tab, richer Adhkar and Hadith pages, and Arabic layout fixes", ar: "تبويب تحديثات أوضح، وصفحات أذكار وحديث أغنى، وإصلاحات في تخطيط العربية" },
      ],
    },
    {
      v: "2.4.0", date: "2026-10-04",
      en: "Our story, a new look and home-screen support", ar: "قصتنا وهوية جديدة ودعم الشاشة الرئيسية",
      items: [
        { en: "New About page with the story behind SalaamStreet and our promise", ar: "صفحة «من نحن» الجديدة مع قصة سلام ستريت ووعدنا" },
        { en: "Updates tab with version history and what's coming next", ar: "تبويب التحديثات مع سجل الإصدارات وما هو قادم" },
        { en: "New SalaamStreet logo", ar: "شعار جديد لسلام ستريت" },
        { en: "Better “Add to Home Screen” support on iPhone and iPad, with launch screens", ar: "دعم أفضل لـ«الإضافة إلى الشاشة الرئيسية» على iPhone وiPad مع شاشات البدء" },
      ],
    },
    {
      v: "2.3.0", date: "2026-10-04",
      en: "Five more languages", ar: "خمس لغات إضافية",
      items: [
        { en: "Urdu, Bengali, Indonesian, Turkish and French (drafts, pending native review)", ar: "الأردية والبنغالية والإندونيسية والتركية والفرنسية (مسودات بانتظار المراجعة)" },
        { en: "Language picker in the top bar; Qur'an translation follows your language", ar: "اختيار اللغة من الشريط العلوي؛ وترجمة القرآن تتبع لغتك" },
      ],
    },
    {
      v: "2.2.0", date: "2026-10-04",
      en: "For mosques, and easier to find", ar: "للمساجد، وأسهل في الوصول",
      items: [
        { en: "Free prayer-times widget for mosque websites", ar: "أداة مجانية لمواقيت الصلاة لمواقع المساجد" },
        { en: "Pages for every surah, the duas, the 99 Names and 60 cities' prayer times", ar: "صفحات لكل سورة والأدعية والأسماء الحسنى ومواقيت ٦٠ مدينة" },
      ],
    },
    {
      v: "2.1.0", date: "2026-10-04",
      en: "Daily habits and deeper study", ar: "عادات يومية ودراسة أعمق",
      items: [
        { en: "Prayer tracker, prayer reminders and a Friday Al-Kahf reminder", ar: "متابعة الصلاة وتنبيهات الصلاة وتذكير الكهف يوم الجمعة" },
        { en: "Guided morning & evening adhkar, and Ramadan mode", ar: "أذكار الصباح والمساء الموجّهة ووضع رمضان" },
        { en: "Qur'an reading plans, juz, memorize mode, search and 9 translations", ar: "خطط قراءة القرآن والأجزاء ووضع الحفظ والبحث و٩ ترجمات" },
        { en: "99 Names of Allah, mosque finder, Learn Arabic and share-as-image", ar: "الأسماء الحسنى والبحث عن المساجد وتعلّم العربية والمشاركة كصورة" },
      ],
    },
    {
      v: "2.0.0", date: "2026-10-04",
      en: "Rebuilt for every screen", ar: "إعادة بناء لكل الشاشات",
      items: [
        { en: "Redesigned for phones, tablets, laptops and large monitors", ar: "تصميم جديد للهواتف والأجهزة اللوحية والحواسيب والشاشات الكبيرة" },
        { en: "Everything is free — the old paid plans were removed", ar: "كل شيء مجاني — أُزيلت الخطط المدفوعة القديمة" },
        { en: "Works offline and can be installed like an app", ar: "يعمل دون اتصال ويمكن تثبيته كتطبيق" },
      ],
    },
    {
      v: "1.0.0", date: "",
      en: "The first SalaamStreet web app", ar: "أول نسخة ويب من سلام ستريت",
      items: [
        { en: "Prayer times, Qibla, Qur'an with audio, hadith, duas, dhikr and the Islamic calendar", ar: "مواقيت الصلاة والقبلة والقرآن بالصوت والحديث والأدعية والذكر والتقويم الهجري" },
      ],
    },
  ];
  // Releases with grouped notes also expose a flat `items` list.
  SS.CHANGELOG.forEach(function (c) {
    if (c.groups && !c.items) c.items = [].concat.apply([], c.groups.map(function (g) { return g.items; }));
  });
  /* What's planned — honest plans in order, never dates. Nothing here is released yet. */
  SS.ROADMAP = [
    { v: "3.1.0", icon: "user", en: "Personalization", ar: "التخصيص",
      den: "A Home screen you arrange yourself: dashboard cards, favourite tools and shortcuts, more notification choices and better mode suggestions.",
      dar: "شاشة رئيسية ترتّبها بنفسك: بطاقات وأدوات مفضلة واختصارات، وخيارات أكثر للتنبيهات، واقتراحات أفضل للأوضاع." },
    { v: "3.2.0", icon: "book", en: "Qur'an Experience", ar: "تجربة القرآن",
      den: "A more cohesive reader: reading history, more translations side by side, better audio and repeat controls, and memorization progress.",
      dar: "قارئ أكثر تكاملًا: سجل القراءة، وترجمات أكثر جنبًا إلى جنب، وتحكم أفضل بالصوت والتكرار، وتتبع الحفظ." },
    { v: "3.3.0", icon: "mosque", en: "Community: mosque pages", ar: "المجتمع: صفحات المساجد",
      den: "Mosque pages with verified Jumu'ah and iqamah times, events and announcements, built on the NVHS MSA page — and shown in Mosque Mode.",
      dar: "صفحات للمساجد بأوقات جمعة وإقامة وفعاليات وإعلانات موثقة، مبنية على صفحة رابطة NVHS — وتظهر في وضع المسجد." },
    { v: "3.4.0", icon: "open-book", en: "Islamic Learning", ar: "التعلّم الإسلامي",
      den: "Organized learning paths with lessons, quizzes and flashcards — Seerah, history and hadith — shared with Kids Mode.",
      dar: "مسارات تعلّم منظّمة بدروس واختبارات وبطاقات — السيرة والتاريخ والحديث — مشتركة مع وضع الأطفال." },
    { v: "3.5.0", icon: "moon", en: "Ramadan Experience", ar: "تجربة رمضان",
      den: "A fuller Ramadan dashboard: suhoor and iftar, fasting tracker, Qur'an goals, Laylat al-Qadr and an Eid countdown — a seasonal feature, not another mode.",
      dar: "لوحة رمضان أشمل: السحور والإفطار، ومتابعة الصيام، وأهداف القرآن، وليلة القدر، والعد التنازلي للعيد — ميزة موسمية لا وضعًا آخر." },
    { v: "3.6.0", icon: "compass", en: "Advanced Islamic Tools", ar: "أدوات إسلامية متقدمة",
      den: "A Hijri date converter, a zakat calculator, better tool search and more that works offline — with every assumption explained.",
      dar: "محوّل التاريخ الهجري، وحاسبة الزكاة، وبحث أفضل في الأدوات، والمزيد مما يعمل دون اتصال — مع شرح كل افتراض." },
    { v: "3.7.0", icon: "users", en: "Family Ecosystem", ar: "منظومة العائلة",
      den: "Building on Kids Mode: shared family learning goals, better progress summaries and family-friendly Ramadan tools.",
      dar: "امتداد لوضع الأطفال: أهداف تعلّم عائلية مشتركة، وملخصات تقدّم أفضل، وأدوات رمضان مناسبة للعائلة." },
    { v: "3.8.0", icon: "bell", en: "Notifications", ar: "التنبيهات",
      den: "Useful, configurable reminders — Jumu'ah, Qur'an, learning, MSA and mosque announcements — with custom schedules and no spam.",
      dar: "تذكيرات مفيدة قابلة للضبط — الجمعة والقرآن والتعلّم وإعلانات الرابطة والمساجد — بجداول مخصصة ودون إزعاج." },
    { v: "3.9.0", icon: "settings", en: "Performance, Security & Polish", ar: "الأداء والأمان والتحسين",
      den: "Faster loading, better offline support, an accessibility and security review, and bug fixes.",
      dar: "تحميل أسرع، ودعم أفضل دون اتصال، ومراجعة لإمكانية الوصول والأمان، وإصلاح الأخطاء." },
  ];
})();
