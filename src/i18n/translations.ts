import type { Locale } from '../types/clearance';

export const UI_COPY: Record<
  Locale,
  {
    brand: string;
    universityName: string;
    navHowItWorks: string;
    navOffices: string;
    navAnnouncements: string;
    navFaq: string;
    loginBtn: string;
    logoutBtn: string;
    heroHeadline: string;
    heroSubhead: string;
    heroPrimaryCta: string;
    heroVerifyLabel: string;
    verifyPlaceholder: string;
    verifyButton: string;
    howTitle: string;
    howSubtitle: string;
    steps: Array<{ title: string; desc: string }>;
    officesTitle: string;
    officesSubtitle: string;
    announcementsTitle: string;
    faqTitle: string;
    loginTitle: string;
    loginSubtitle: string;
    idLabel: string;
    passwordLabel: string;
    rememberMe: string;
    forgotPassword: string;
    signInAction: string;
    backToHome: string;
    dashboardTitle: string;
    newRequestBtn: string;
    officesCleared: string;
    downloadCertBtn: string;
    stepperTitle: string;
    historyTitle: string;
    notificationsTitle: string;
    markAllRead: string;
    emptyNotifications: string;
    resubmitBtn: string;
    statuses: Record<'Pending' | 'In Review' | 'Approved' | 'Rejected' | 'Info Requested' | 'Locked', string>;
    offlineBanner: string;
  }
> = {
  en: {
    brand: 'MWU Clearance',
    universityName: 'Madda Walabu University · Bale Robe, Oromia',
    navHowItWorks: 'How It Works',
    navOffices: 'Clearance Units',
    navAnnouncements: 'Announcements',
    navFaq: 'FAQ',
    loginBtn: 'Login',
    logoutBtn: 'Logout',
    heroHeadline: 'Clearance without the queues',
    heroSubhead:
      'Request, track and complete your clearance online — no more walking between offices. Follow all 8 clearance units across 4 stages and print your QR-verified Clearance Slip.',
    heroPrimaryCta: 'Start Clearance Request',
    heroVerifyLabel: 'Verify a Clearance Slip',
    verifyPlaceholder: 'Enter serial e.g. CS-2026-0148 or MWU-CERT-2026-8F4A21C',
    verifyButton: 'Verify Slip',
    howTitle: 'How Digital Clearance Works',
    howSubtitle: 'Four defined stages from submission to Registrar Clearance Slip.',
    steps: [
      {
        title: '01. Login & Submit Request',
        desc: 'Sign in with your University ID. Select Graduation, Withdrawal, Dismissal, or Transfer and upload required documents.',
      },
      {
        title: '02. Stage 1 Parallel Units (5)',
        desc: 'Library, Cafeteria, Student Dormitory, Sports and Property, and Finance review your request at the same time.',
      },
      {
        title: '03. Academic & Dean Stages',
        desc: 'Stage 2 (Department Head) opens after Stage 1 approvals, followed by Stage 3 (College Dean).',
      },
      {
        title: '04. Registrar & Clearance Slip',
        desc: 'Stage 4 (Registrar) completes final verification and issues a printable QR-verified Clearance Slip.',
      },
    ],
    officesTitle: 'Eight University Clearance Units & Contacts',
    officesSubtitle: 'Reach any clearance unit across Madda Walabu University campuses.',
    announcementsTitle: 'Registrar & ICT Announcements',
    faqTitle: 'Frequently Asked Questions',
    loginTitle: 'Welcome Back',
    loginSubtitle: 'Sign in to access your clearance account',
    idLabel: 'University ID',
    passwordLabel: 'Password',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',
    signInAction: 'LOGIN',
    backToHome: 'Back to Home',
    dashboardTitle: 'Student Dashboard',
    newRequestBtn: 'New Clearance Request',
    officesCleared: 'units approved',
    downloadCertBtn: 'Print Clearance Slip',
    stepperTitle: 'Clearance Status Tracking',
    historyTitle: 'Clearance History',
    notificationsTitle: 'Recent Notifications',
    markAllRead: 'Mark all read',
    emptyNotifications: 'No notifications yet.',
    resubmitBtn: 'Resolve & Resubmit',
    statuses: {
      Pending: 'Pending',
      'In Review': 'In Review',
      Approved: 'Approved',
      Rejected: 'Rejected',
      'Info Requested': 'Info Requested',
      Locked: 'Not Started',
    },
    offlineBanner: 'Offline mode — showing cached clearance data.',
  },
  om: {
    brand: 'MWU Clearance',
    universityName: 'Yuunivarsiitii Madda Walaabuu · Roobee Baalee, Oromiyaa',
    navHowItWorks: 'Akkaataa Hojii',
    navOffices: 'Waajjiraalee',
    navAnnouncements: 'Beeksisaa',
    navFaq: 'Gaaffilee',
    loginBtn: 'Seeni',
    logoutBtn: 'Ba’i',
    heroHeadline: 'Qulqullina hiriira malee',
    heroSubhead:
      'Gaaffii qulqullina eebbaa, barumsa dhaabuu fi jijjiirraa karaa toora interneetii dhiyeessi. Waajjiraalee 8 sadarkaa 4 keessatti hordofuun waraqaa ragaa QR fudhadhu.',
    heroPrimaryCta: 'Gaaffii Jalqabi',
    heroVerifyLabel: 'Waraqaa Ragaa Mirkaneessi',
    verifyPlaceholder: 'Lakkoofsa galchi fkn. CS-2026-0148',
    verifyButton: 'Mirkaneessi',
    howTitle: 'Adeemsi Qulqullina Diijitaalaa Akkamitti Hojjeta',
    howSubtitle: 'Sadarkaalee ifaa afur gaaffii irraa hanga waraqaa ragaa Reejistiraaraatti.',
    steps: [
      {
        title: '01. Seeniitii Ergi',
        desc: 'Lakkoofsa eenyummaa yuunivarsiitii keetiin seeni. Ragaalee barbaachisan ol-kaa’i.',
      },
      {
        title: '02. Sadarkaa 1ffaa (Waajjiraalee 5)',
        desc: 'Mana Kitaabaa, Kaafeeteeriyaa, Dormii, Ispoortii fi Qabeenya, fi Faayinaansiin yeroo tokkotti ilaalu.',
      },
      {
        title: '03. Muummee fi Diinii',
        desc: 'Sadarkaan 2ffaa (Hogganaa Muummee) fi Sadarkaan 3ffaa (Diinii Kolleejjii) tartiibaan mirkaneessu.',
      },
      {
        title: '04. Reejistiraaraa fi Waraqaa QR',
        desc: 'Waajjirri Reejistiraaraa mirkaneessa dhumaa kennee PDF koodii QR qabu siif kenna.',
      },
    ],
    officesTitle: 'Waajjiraalee Qulqullinaa 8 fi Teessoo',
    officesSubtitle: 'Waajjiraalee Yuunivarsiitii Madda Walaabuu qunnami.',
    announcementsTitle: 'Beeksisa Reejistiraaraa fi ICT',
    faqTitle: 'Gaaffilee Yeroo Baay’ee Gaafataman',
    loginTitle: 'Baga Nagaan Dhuftan',
    loginSubtitle: 'Herrega qulqullina keessan seenuuf ID Yuunivarsiitii fayyadamaa.',
    idLabel: 'ID Yuunivarsiitii',
    passwordLabel: 'Jecha Darbii',
    rememberMe: 'Na yaadadhu',
    forgotPassword: 'Jecha darbii dagattee?',
    signInAction: 'SEENI',
    backToHome: 'Gara Fuula Duraatti Deebi’i',
    dashboardTitle: 'Daashboordii Barataa',
    newRequestBtn: 'Gaaffii Haaraa',
    officesCleared: 'waajjiraaleen mirkanaa’an',
    downloadCertBtn: 'Waraqaa Ragaa Maxxansi',
    stepperTitle: 'Hordoffii Haala Qulqullinaa',
    historyTitle: 'Seenaa Qulqullinaa',
    notificationsTitle: 'Beeksisaalee Dhihoo',
    markAllRead: 'Hunda dubbifame godhi',
    emptyNotifications: 'Beeksisni haaraan hin jiru.',
    resubmitBtn: 'Furiitii Deebisi',
    statuses: {
      Pending: 'Eegaa Jira',
      'In Review': 'Ilaalamaa Jira',
      Approved: 'Mirkanaa’e',
      Rejected: 'Kuffifame',
      'Info Requested': 'Odeeffannoo Gaafatame',
      Locked: 'Hin Jalqabamne',
    },
    offlineBanner: 'Interneetii malee — deetaa kuufame agarsiisaa jira.',
  },
  am: {
    brand: 'MWU Clearance',
    universityName: 'መዳ ወላቡ ዩኒቨርሲቲ · ባሌ ሮቤ፣ ኦሮሚያ',
    navHowItWorks: 'አሰራር',
    navOffices: 'ክፍሎች',
    navAnnouncements: 'ማስታወቂያዎች',
    navFaq: 'ጥያቄዎች',
    loginBtn: 'ግባ',
    logoutBtn: 'ውጣ',
    heroHeadline: 'ያለ ሰልፍ ዲጂታል ክሊራንስ',
    heroSubhead:
      'የምረቃ፣ የመልቀቂያ እና የዝውውር ክሊራንስ ጥያቄዎን በመስመር ላይ ያቅርቡ። 8ቱን የክሊራንስ ክፍሎች በ4 ደረጃዎች ይከታተሉ እና የQR ሰርተፍኬትዎን ያውርዱ።',
    heroPrimaryCta: 'ክሊራንስ ጀምር',
    heroVerifyLabel: 'የክሊራንስ ወረቀት ያረጋግጡ',
    verifyPlaceholder: 'መለያ ቁጥር ያስገቡ ምሳሌ CS-2026-0148',
    verifyButton: 'አረጋግጥ',
    howTitle: 'ዲጂታል ክሊራንስ እንዴት ይሰራል',
    howSubtitle: 'ከጥያቄ ማቅረብ እስከ ሬጅስትራር ማረጋገጫ ድረስ 4 ደረጃዎች።',
    steps: [
      {
        title: '01. ይግቡ እና ያመልክቱ',
        desc: 'በዩኒቨርሲቲ መታወቂያዎ ይግቡ እና አስፈላጊ ሰነዶችን ያያይዙ።',
      },
      {
        title: '02. ደረጃ 1 (5 ክፍሎች በአንድ ጊዜ)',
        desc: 'ቤተ-መጻሕፍት፣ ካፌቴሪያ፣ መኖሪያ፣ ስፖርትና ንብረት፣ እና ፋይናንስ በተመሳሳይ ጊዜ ያረጋግጣሉ።',
      },
      {
        title: '03. ትምህርት ክፍል እና ዲን',
        desc: 'ደረጃ 2 (ትምህርት ክፍል ኃላፊ) እና ደረጃ 3 (ኮሌጅ ዲን) በቅደም ተከተል ያጸድቃሉ።',
      },
      {
        title: '04. ሬጅስትራር እና QR ወረቀት',
        desc: 'ደረጃ 4 (ሬጅስትራር) የመጨረሻውን ፈቃድ ሲሰጥ በQR ኮድ የተረጋገጠ PDF ይወጣል።',
      },
    ],
    officesTitle: 'ስምንቱ የክሊራንስ ክፍሎች እና አድራሻዎች',
    officesSubtitle: 'የመዳ ወላቡ ዩኒቨርሲቲ የክሊራንስ ክፍሎችን ያግኙ።',
    announcementsTitle: 'የሬጅስትራር እና አይሲቲ ማስታወቂያዎች',
    faqTitle: 'በተደጋጋሚ የሚጠየቁ ጥያቄዎች',
    loginTitle: 'እንኳን በደህና መጡ',
    loginSubtitle: 'ወደ ክሊራንስ መለያዎ ለመግባት የዩኒቨርሲቲ መታወቂያዎን ይጠቀሙ።',
    idLabel: 'የዩኒቨርሲቲ መታወቂያ',
    passwordLabel: 'የይለፍ ቃል',
    rememberMe: 'አስታውሰኝ',
    forgotPassword: 'የይለፍ ቃል ረስተዋል?',
    signInAction: 'ግባ',
    backToHome: 'ወደ መነሻ ገጽ ተመለስ',
    dashboardTitle: 'የተማሪ ዳሽቦርድ',
    newRequestBtn: 'አዲስ የክሊራንስ ጥያቄ',
    officesCleared: 'ክፍሎች ጸድቀዋል',
    downloadCertBtn: 'ክሊራንስ አትም',
    stepperTitle: 'የክሊራንስ ሁኔታ መከታተያ',
    historyTitle: 'የክሊራንስ ታሪክ',
    notificationsTitle: 'የቅርብ ጊዜ ማሳወቂያዎች',
    markAllRead: 'ሁሉንም እንደተነበበ ምልክት አድርግ',
    emptyNotifications: 'ምንም ማሳወቂያ የለም።',
    resubmitBtn: 'አስተካክለው እንደገና ያቅርቡ',
    statuses: {
      Pending: 'በመጠበቅ ላይ',
      'In Review': 'በግምገማ ላይ',
      Approved: 'ጸድቋል',
      Rejected: 'ውድቅ ተደርጓል',
      'Info Requested': 'ተጨማሪ መረጃ ተጠይቋል',
      Locked: 'አልተጀመረም',
    },
    offlineBanner: 'ያለ ኢንተርኔት — የተቀመጠ መረጃ እየታየ ነው።',
  },
};
