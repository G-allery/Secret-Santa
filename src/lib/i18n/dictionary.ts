export type Locale = 'ar' | 'en';

export interface TranslationEntry {
  ar: string;
  en: string;
  approved: boolean;
  category: 'navigation' | 'auth' | 'dashboard' | 'events' | 'registration' | 'draw' | 'reveal' | 'security' | 'validation' | 'common';
  notes?: string;
}

/**
 * Centralized Localization Dictionary
 * - Approved terms MUST NOT be altered without owner approval.
 * - Approved: "My Events" = "الفعاليات"
 * - All other Arabic translations are provisional and marked approved: false.
 */
export const TRANSLATION_DICTIONARY = {
  // Approved terminology
  'nav.myEvents': {
    ar: 'الفعاليات',
    en: 'My Events',
    approved: true,
    category: 'navigation',
    notes: 'Owner-approved primary terminology',
  },

  // Common & Brand
  'app.title': {
    ar: 'سيكرت سانتا',
    en: 'Secret Santa',
    approved: false,
    category: 'common',
  },
  'app.subtitle': {
    ar: 'منصة تنظيم تبادل الهدايا',
    en: 'Multi-Event Gift Exchange Platform',
    approved: false,
    category: 'common',
  },
  'common.loading': {
    ar: 'جاري التحميل...',
    en: 'Loading...',
    approved: false,
    category: 'common',
  },
  'common.save': {
    ar: 'حفظ',
    en: 'Save',
    approved: false,
    category: 'common',
  },
  'common.cancel': {
    ar: 'إلغاء',
    en: 'Cancel',
    approved: false,
    category: 'common',
  },
  'common.delete': {
    ar: 'حذف',
    en: 'Delete',
    approved: false,
    category: 'common',
  },
  'common.edit': {
    ar: 'تعديل',
    en: 'Edit',
    approved: false,
    category: 'common',
  },
  'common.close': {
    ar: 'إغلاق',
    en: 'Close',
    approved: false,
    category: 'common',
  },
  'common.confirm': {
    ar: 'تأكيد',
    en: 'Confirm',
    approved: false,
    category: 'common',
  },
  'common.copy': {
    ar: 'نسخ الرابط',
    en: 'Copy Link',
    approved: false,
    category: 'common',
  },
  'common.copied': {
    ar: 'تم النسخ!',
    en: 'Copied!',
    approved: false,
    category: 'common',
  },
  'common.search': {
    ar: 'ابحث عن فعالية...',
    en: 'Search events...',
    approved: false,
    category: 'common',
  },
  'common.all': {
    ar: 'الكل',
    en: 'All',
    approved: false,
    category: 'common',
  },
  'common.back': {
    ar: 'رجوع',
    en: 'Back',
    approved: false,
    category: 'common',
  },
  'common.languageToggle': {
    ar: 'English',
    en: 'العربية',
    approved: false,
    category: 'navigation',
  },
  'common.optional': {
    ar: 'اختياري',
    en: 'Optional',
    approved: false,
    category: 'common',
  },
  'common.required': {
    ar: 'مطلوب',
    en: 'Required',
    approved: false,
    category: 'common',
  },
  'common.actions': {
    ar: 'الإجراءات',
    en: 'Actions',
    approved: false,
    category: 'common',
  },
  'common.yes': {
    ar: 'نعم',
    en: 'Yes',
    approved: false,
    category: 'common',
  },
  'common.no': {
    ar: 'لا',
    en: 'No',
    approved: false,
    category: 'common',
  },

  // Navigation & Dashboard Sections (Mobile & Desktop)
  'nav.overview': {
    ar: 'الرئيسية',
    en: 'Overview',
    approved: false,
    category: 'navigation',
  },
  'nav.participants': {
    ar: 'المشاركين',
    en: 'Participants',
    approved: false,
    category: 'navigation',
  },
  'nav.draw': {
    ar: 'السحب',
    en: 'Draw',
    approved: false,
    category: 'navigation',
  },
  'nav.settings': {
    ar: 'الإعدادات',
    en: 'Settings',
    approved: false,
    category: 'navigation',
  },
  'nav.invitations': {
    ar: 'الدعوات',
    en: 'Invitations',
    approved: false,
    category: 'navigation',
  },
  'nav.admins': {
    ar: 'المشرفين',
    en: 'Admins',
    approved: false,
    category: 'navigation',
  },
  'nav.reveal': {
    ar: 'الكشف العام',
    en: 'Reveal',
    approved: false,
    category: 'navigation',
  },
  'nav.history': {
    ar: 'السجل',
    en: 'History',
    approved: false,
    category: 'navigation',
  },
  'nav.globalSettings': {
    ar: 'إعدادات المنصة',
    en: 'Global Settings',
    approved: false,
    category: 'navigation',
  },
  'nav.logout': {
    ar: 'تسجيل الخروج',
    en: 'Sign Out',
    approved: false,
    category: 'navigation',
  },
  'nav.login': {
    ar: 'دخول الإدارة',
    en: 'Admin Sign In',
    approved: false,
    category: 'navigation',
  },

  // Authentication
  'auth.title': {
    ar: 'تسجيل دخول الإدارة',
    en: 'Administrator Sign In',
    approved: false,
    category: 'auth',
  },
  'auth.subtitle': {
    ar: 'سجّل الدخول لإدارة الفعاليات والمشاركين والسحوبات',
    en: 'Sign in to manage events, participants, and draws',
    approved: false,
    category: 'auth',
  },
  'auth.email': {
    ar: 'البريد الإلكتروني',
    en: 'Email Address',
    approved: false,
    category: 'auth',
  },
  'auth.password': {
    ar: 'كلمة المرور',
    en: 'Password',
    approved: false,
    category: 'auth',
  },
  'auth.submit': {
    ar: 'دخول',
    en: 'Sign In',
    approved: false,
    category: 'auth',
  },
  'auth.invalidCredentials': {
    ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
    en: 'Invalid email or password',
    approved: false,
    category: 'auth',
  },
  'auth.unauthorized': {
    ar: 'يجب تسجيل الدخول أولاً',
    en: 'Authentication required',
    approved: false,
    category: 'auth',
  },
  'auth.forbidden': {
    ar: 'ليس لديك صلاحية للوصول إلى هذه الفعالية',
    en: 'You do not have permission to access this event',
    approved: false,
    category: 'auth',
  },
  'auth.roleOwner': {
    ar: 'المالك العام',
    en: 'Global Owner',
    approved: false,
    category: 'auth',
  },
  'auth.roleAdmin': {
    ar: 'مشرف فعالية',
    en: 'Event Admin',
    approved: false,
    category: 'auth',
  },

  // Global Dashboard
  'dashboard.totalEvents': {
    ar: 'إجمالي الفعاليات',
    en: 'Total Events',
    approved: false,
    category: 'dashboard',
  },
  'dashboard.activeEvents': {
    ar: 'الفعاليات النشطة',
    en: 'Active Events',
    approved: false,
    category: 'dashboard',
  },
  'dashboard.completedEvents': {
    ar: 'الفعاليات المكتملة',
    en: 'Completed Events',
    approved: false,
    category: 'dashboard',
  },
  'dashboard.totalParticipants': {
    ar: 'إجمالي المشاركين',
    en: 'Total Participants',
    approved: false,
    category: 'dashboard',
  },
  'dashboard.upcomingReveals': {
    ar: 'مواعيد الكشف القادمة',
    en: 'Upcoming Reveals',
    approved: false,
    category: 'dashboard',
  },
  'dashboard.createEvent': {
    ar: 'إنشاء فعالية جديدة',
    en: 'Create New Event',
    approved: false,
    category: 'dashboard',
  },
  'dashboard.openEvent': {
    ar: 'إدارة الفعالية',
    en: 'Manage Event',
    approved: false,
    category: 'dashboard',
  },
  'dashboard.noEvents': {
    ar: 'لا توجد فعاليات مطابقة حالياً',
    en: 'No matching events found',
    approved: false,
    category: 'dashboard',
  },

  // Event Statuses
  'status.draft': {
    ar: 'مسودة',
    en: 'Draft',
    approved: false,
    category: 'events',
  },
  'status.registration_open': {
    ar: 'التسجيل مفتوح',
    en: 'Registration Open',
    approved: false,
    category: 'events',
  },
  'status.registration_closed': {
    ar: 'التسجيل مغلق',
    en: 'Registration Closed',
    approved: false,
    category: 'events',
  },
  'status.drawn': {
    ar: 'تم السحب',
    en: 'Draw Active',
    approved: false,
    category: 'events',
  },
  'status.revealed': {
    ar: 'تم الكشف العام',
    en: 'Publicly Revealed',
    approved: false,
    category: 'events',
  },
  'status.completed': {
    ar: 'مكتملة',
    en: 'Completed',
    approved: false,
    category: 'events',
  },

  // Event Form & Details
  'event.name': {
    ar: 'اسم الفعالية',
    en: 'Event Name',
    approved: false,
    category: 'events',
  },
  'event.description': {
    ar: 'وصف الفعالية',
    en: 'Description',
    approved: false,
    category: 'events',
  },
  'event.exchangeDate': {
    ar: 'تاريخ تبادل الهدايا',
    en: 'Exchange Date',
    approved: false,
    category: 'events',
  },
  'event.exchangeTime': {
    ar: 'وقت تبادل الهدايا',
    en: 'Exchange Time',
    approved: false,
    category: 'events',
  },
  'event.timezone': {
    ar: 'المنطقة الزمنية',
    en: 'Timezone',
    approved: false,
    category: 'events',
  },
  'event.revealDate': {
    ar: 'موعد الكشف التلقائي (بعد 24 ساعة)',
    en: 'Automatic Reveal (24h after exchange)',
    approved: false,
    category: 'events',
  },
  'event.giftBudget': {
    ar: 'ميزانية الهدية',
    en: 'Gift Budget',
    approved: false,
    category: 'events',
  },
  'event.currency': {
    ar: 'العملة',
    en: 'Currency',
    approved: false,
    category: 'events',
  },
  'event.imageUrl': {
    ar: 'صورة الفعالية (رابط)',
    en: 'Event Image URL',
    approved: false,
    category: 'events',
  },
  'event.preventMutual': {
    ar: 'منع التبادل المتبادل (أ لـ ب و ب لـ أ)',
    en: 'Prevent mutual gift exchanges (A↔B)',
    approved: false,
    category: 'events',
  },
  'event.excludedPairs': {
    ar: 'استثناءات التوزيع (ثنائيات ممنوعة)',
    en: 'Excluded Pairs (Couples / Restrictions)',
    approved: false,
    category: 'events',
  },
  'event.registrationLink': {
    ar: 'رابط التسجيل العام',
    en: 'Public Registration Link',
    approved: false,
    category: 'events',
  },
  'event.publicRevealLink': {
    ar: 'رابط الكشف العام',
    en: 'Public Reveal Link',
    approved: false,
    category: 'events',
  },
  'event.deleteConfirm': {
    ar: 'هل أنت متأكد من حذف هذه الفعالية وكل بياناتها نهائياً؟',
    en: 'Are you sure you want to permanently delete this event and all its data?',
    approved: false,
    category: 'events',
  },
  'event.markCompleted': {
    ar: 'إنهاء وأرشفة الفعالية',
    en: 'Mark Event Completed',
    approved: false,
    category: 'events',
  },

  // Registration (Egyptian-friendly casual Arabic for participants)
  'reg.welcomeTitle': {
    ar: 'أهلاً بيك في سيكرت سانتا!',
    en: 'Welcome to Secret Santa!',
    approved: false,
    category: 'registration',
    notes: 'Egyptian-friendly casual participant greeting',
  },
  'reg.joinPrompt': {
    ar: 'اكتب اسمك عشان تدخل السحب وتعرف هتجيب هدية لمين',
    en: 'Enter your name to join the gift exchange',
    approved: false,
    category: 'registration',
  },
  'reg.firstName': {
    ar: 'الاسم الأول',
    en: 'First Name',
    approved: false,
    category: 'registration',
  },
  'reg.lastName': {
    ar: 'اسم العيلة',
    en: 'Last Name',
    approved: false,
    category: 'registration',
  },
  'reg.submit': {
    ar: 'سجّلني في الفعالية',
    en: 'Join Event',
    approved: false,
    category: 'registration',
  },
  'reg.successTitle': {
    ar: 'تم تسجيلك بنجاح!',
    en: 'You are registered!',
    approved: false,
    category: 'registration',
  },
  'reg.successBody': {
    ar: 'اسمك اتضاف لقائمة الفعالية. استنى لينك الدعوة الخاص بيك من المنظم بعد ما السحب يتعمل.',
    en: 'You have been added to this event. Wait for your private invitation link from the organizer once the draw runs.',
    approved: false,
    category: 'registration',
  },
  'reg.closedTitle': {
    ar: 'التسجيل مقفول حالياً',
    en: 'Registration is currently closed',
    approved: false,
    category: 'registration',
  },
  'reg.closedBody': {
    ar: 'المنظم قفل التسجيل للفعالية دي أو السحب بدأ بالفعل.',
    en: 'The organizer has closed registration or the draw has already started.',
    approved: false,
    category: 'registration',
  },
  'reg.duplicateWarning': {
    ar: 'الاسم ده مسجل قبل كده في نفس الفعالية! لو إنت شخص تاني بنفس الاسم، اكتب علامة مميزة أو لقب عشان نفرّق بينكم.',
    en: 'This name is already registered in this event! If you are a different person with the same name, add a distinguishing note or nickname.',
    approved: false,
    category: 'registration',
  },
  'reg.alreadyRegisteredDevice': {
    ar: 'تم التسجيل من هذا الجهاز بالفعل! مسموح بمشارك واحد فقط لكل جهاز ولا يمكن إدخال اسم آخر. من فضلك تواصل مع أحد المشرفين (Admin).',
    en: 'This device has already registered! Only one participant per device is allowed and you cannot enter another name. Please contact an administrator.',
    approved: false,
    category: 'registration',
  },
  'reg.clarificationNote': {
    ar: 'علامة مميزة / لقب (عشان نفرّق التشابه)',
    en: 'Distinguishing note / nickname',
    approved: false,
    category: 'registration',
  },
  'reg.confirmDifferentPerson': {
    ar: 'تأكيد التسجيل كشخص مختلف',
    en: 'Confirm registration as a different person',
    approved: false,
    category: 'registration',
  },
  'reg.toggleOpen': {
    ar: 'فتح التسجيل',
    en: 'Open Registration',
    approved: false,
    category: 'registration',
  },
  'reg.toggleClose': {
    ar: 'إغلاق التسجيل',
    en: 'Close Registration',
    approved: false,
    category: 'registration',
  },

  // Participants Management
  'part.addManual': {
    ar: 'إضافة مشارك يدوياً',
    en: 'Add Participant Manually',
    approved: false,
    category: 'events',
  },
  'part.duplicateBadge': {
    ar: 'تشابه أسماء - يحتاج مراجعة',
    en: 'Duplicate Name — Review',
    approved: false,
    category: 'events',
  },
  'part.selfRegistered': {
    ar: 'تسجيل ذاتي',
    en: 'Self-registered',
    approved: false,
    category: 'events',
  },
  'part.adminAdded': {
    ar: 'مضاف من الإدارة',
    en: 'Added by admin',
    approved: false,
    category: 'events',
  },
  'part.empty': {
    ar: 'لا يوجد مشاركون بعد. شارك رابط التسجيل أو أضف مشاركين يدوياً.',
    en: 'No participants yet. Share the registration link or add participants manually.',
    approved: false,
    category: 'events',
  },
  'part.secretSantaBtn': {
    ar: 'SECRET SANTA',
    en: 'SECRET SANTA',
    approved: true,
    category: 'security',
    notes: 'Exact button label specified in prompt',
  },

  // Draw & Redraw & Invitations
  'draw.generate': {
    ar: 'إجراء السحب العشوائي',
    en: 'Generate Draw',
    approved: false,
    category: 'draw',
  },
  'draw.redraw': {
    ar: 'إعادة السحب (Redraw)',
    en: 'Redraw',
    approved: false,
    category: 'draw',
  },
  'draw.redrawConfirmTitle': {
    ar: 'تأكيد إعادة السحب',
    en: 'Confirm Redraw',
    approved: false,
    category: 'draw',
  },
  'draw.redrawConfirmBody': {
    ar: 'إعادة السحب هتبطل كل التوزيعات القديمة وكل روابط الدعوة الخاصة السابقة فوراً، وهتعمل روابط جديدة بنفس المشاركين الحاليين من غير ما يسجلوا تاني. هل تريد المتابعة؟',
    en: 'Redrawing will immediately invalidate all previous assignments and private invitation links, and generate fresh links for the current participants without requiring re-registration. Continue?',
    approved: false,
    category: 'draw',
  },
  'draw.notEnoughParticipants': {
    ar: 'لازم يكون في مشاركين على الأقل عشان نقدر نعمل السحب',
    en: 'At least 2 participants are required to generate a draw',
    approved: false,
    category: 'draw',
  },
  'draw.impossibleConstraints': {
    ar: 'تعذر إيجاد توزيع صالح بالقيود الحالية. راجع الاستثناءات أو عدد المشاركين (السحب القديم لم يتأثر).',
    en: 'Could not find a valid assignment with current restrictions. Adjust exclusions or participants (previous draw unchanged).',
    approved: false,
    category: 'draw',
  },
  'draw.activeRun': {
    ar: 'السحب النشط رقم',
    en: 'Active Draw #',
    approved: false,
    category: 'draw',
  },
  'draw.disabledAfterReveal': {
    ar: 'إعادة السحب غير متاحة بعد الكشف العام أو اكتمال الفعالية',
    en: 'Redraw is disabled after public reveal or event completion',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterBtn': {
    ar: 'إضافة مشارك بعد القرعة',
    en: 'Add Participant After Draw',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterSubtitle': {
    ar: 'أضف مشاركاً جديداً واختر مشاركاً حالياً واحداً فقط للتبديل معه دون كشف أي نتائج.',
    en: 'Add a new participant and select exactly one existing participant to switch with without revealing any assignments.',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterSelectExisting': {
    ar: 'اختر مشاركاً حالياً واحداً للتبديل معه',
    en: 'Select ONE existing participant to switch with',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterNewParticipant': {
    ar: 'بيانات المشارك الجديد',
    en: 'New Participant Details',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterConfirmMsg': {
    ar: 'أنت متأكد إنك عايز تضيف المشارك ده وتبدّله مع الشخص اللي اخترته؟ هيتم تعديل توزيع شخصين بس، وباقي القرعة هتفضل زي ما هي.',
    en: 'Are you sure you want to add this participant and switch with the selected person? Only two assignments will change, and the rest of the draw will stay the same.',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterSuccess': {
    ar: 'تم إضافة المشارك وتحديث القرعة بنجاح!',
    en: 'Participant added and draw updated successfully!',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterAlreadyExists': {
    ar: 'هذا المشارك موجود بالفعل في هذه الفعالية.',
    en: 'This participant already exists in this event.',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterNotifyChanged': {
    ar: 'تم إشعار المشارك الحالي بتغيير توزيعه وتجهيز رابطه الجديد:',
    en: 'Existing participant notified of assignment change with updated link:',
    approved: false,
    category: 'draw',
  },
  'draw.addAfterNotifyReady': {
    ar: 'تم إشعار المشارك الجديد بجاهزية توزيعه وتجهيز رابطه:',
    en: 'New participant notified that their assignment is ready:',
    approved: false,
    category: 'draw',
  },
  'inv.pending': {
    ar: 'لم يُفتح بعد',
    en: 'Pending',
    approved: false,
    category: 'draw',
  },
  'inv.redeemed': {
    ar: 'تم الفتح',
    en: 'Redeemed',
    approved: false,
    category: 'draw',
  },
  'inv.revoked': {
    ar: 'ملغي',
    en: 'Revoked',
    approved: false,
    category: 'draw',
  },
  'inv.replaceLink': {
    ar: 'إصدار رابط بديل',
    en: 'Issue Replacement Link',
    approved: false,
    category: 'draw',
  },
  'inv.replaceConfirm': {
    ar: 'سيتم إلغاء الرابط السابق فوراً وإصدار رابط جديد بدون تغيير نتيجة السحب.',
    en: 'The old link will be revoked immediately and a new link issued without changing the draw.',
    approved: false,
    category: 'draw',
  },

  // Private Participant Invitation & Reveal
  'invite.welcome': {
    ar: 'أهلاً يا',
    en: 'Welcome,',
    approved: false,
    category: 'reveal',
  },
  'invite.readyText': {
    ar: 'دعوتك الخاصة جاهزة! لما تكون لوحدك ومحدش باصص في شاشتك، اضغط الزر عشان تعرف هتجيب هدية لمين.',
    en: 'Your private invitation is ready! When nobody is looking at your screen, press the button below to reveal your recipient.',
    approved: false,
    category: 'reveal',
  },
  'invite.revealBtn': {
    ar: 'اكشف عن شخصي',
    en: 'Reveal My Person',
    approved: false,
    category: 'reveal',
  },
  'invite.yourPersonIs': {
    ar: 'الشخص اللي هتجيبله هديتك هو:',
    en: 'Your Secret Santa recipient is:',
    approved: false,
    category: 'reveal',
  },
  'invite.alreadyUsedTitle': {
    ar: 'اللينك ده بيشتغل مرة واحدة بس واتفتح بالفعل!',
    en: 'This link only works once and has already been opened!',
    approved: false,
    category: 'reveal',
  },
  'invite.alreadyUsedBody': {
    ar: 'للحفاظ على سرية السحب، كل لينك بيتفتح مرة واحدة بس — لو خرجت من الصفحة ورجعت أو بعتّه لحد تاني مش هيفتح تاني. لو في أي مشكلة تواصل مع الأدمن (Admin).',
    en: 'For privacy, this link only works one time. Re-opening after leaving or sharing it with anyone else is blocked. If there is a problem, please contact the admin.',
    approved: false,
    category: 'reveal',
  },
  'invite.invalidOrRevokedTitle': {
    ar: 'الرابط غير صالح أو تم إلغاؤه',
    en: 'Invalid or revoked invitation link',
    approved: false,
    category: 'reveal',
  },
  'invite.invalidOrRevokedBody': {
    ar: 'ممكن يكون اتعمل إعادة سحب (Redraw) أو اتصدرلك رابط جديد. اطلب الرابط الأحدث من منظم الفعالية.',
    en: 'A redraw may have happened or a replacement link was issued. Please ask the event organizer for your latest link.',
    approved: false,
    category: 'reveal',
  },
  'invite.sessionBoundNotice': {
    ar: '⚠️ تنبيه مهم: اللينك ده بيشتغل مرة واحدة بس! لو قفلت الصفحة أو خرجت منها ورجعت مش هيفتح تاني.',
    en: '⚠️ Important: This link only works ONE TIME! If you leave or refresh this page, it will not show the name again.',
    approved: false,
    category: 'reveal',
  },

  // Screenshot Protection
  'sec.hiddenOnBlur': {
    ar: 'اضغط باستمرار هنا لرؤية الاسم (يختفي فوراً عند رفع إصبعك)',
    en: 'Press & hold here to peek at the name (hides immediately on release)',
    approved: false,
    category: 'security',
  },
  'sec.captureWarning': {
    ar: 'الموقع لا يسمح بالتصوير أو تسجيل الشاشة أو النسخ لهذه النتيجة السرية!',
    en: 'This site does not allow screenshots, screen recording, or copying of your secret match!',
    approved: false,
    category: 'security',
  },
  'sec.disclaimer': {
    ar: 'تم تفعيل أقصى حماية للمتصفح لمنع النسخ والطباعة وتسجيل الشاشة وحجب الشاشة عند الخروج، مع التنبيه أن الكاميرات الخارجية أو أدوات النظام لا يمكن منعها تقنياً من أي موقع.',
    en: 'Maximum browser protections are active to block copying, printing, screen capture APIs, and blur/blackout on switch; note that external cameras cannot be technically blocked by any website.',
    approved: false,
    category: 'security',
  },

  // Admin Secret Santa Lookup
  'lookup.title': {
    ar: 'كشف التوزيع الإداري',
    en: 'Admin Assignment Lookup',
    approved: false,
    category: 'security',
  },
  'lookup.prompt': {
    ar: 'أدخل كلمة مرور التحقق لعرض الشخص المخصص لهذا المشارك. سيتم تسجيل العملية في سجل المراجعة.',
    en: 'Enter verification password to inspect this participant’s recipient. This lookup is logged.',
    approved: false,
    category: 'security',
  },
  'lookup.passwordLabel': {
    ar: 'كلمة مرور التحقق',
    en: 'Verification Password',
    approved: false,
    category: 'security',
  },
  'lookup.verifyBtn': {
    ar: 'تحقق واعرض النتيجة',
    en: 'Verify & Inspect',
    approved: false,
    category: 'security',
  },
  'lookup.wrongPassword': {
    ar: 'كلمة مرور التحقق غير صحيحة',
    en: 'Incorrect verification password',
    approved: false,
    category: 'security',
  },
  'lookup.rateLimited': {
    ar: 'محاولات كثيرة خاطئة. يرجى الانتظار عدة دقائق ثم المحاولة مجدداً.',
    en: 'Too many failed attempts. Please wait a few minutes before trying again.',
    approved: false,
    category: 'security',
  },
  'lookup.givesTo': {
    ar: 'يهدي إلى:',
    en: 'Gives a gift to:',
    approved: false,
    category: 'security',
  },

  // Public Reveal Page
  'reveal.publicTitle': {
    ar: 'الكشف العام لسيكرت سانتا',
    en: 'Secret Santa Public Reveal',
    approved: false,
    category: 'reveal',
  },
  'reveal.lockedTitle': {
    ar: 'لسه وقت الكشف مجاش!',
    en: 'Not revealed yet!',
    approved: false,
    category: 'reveal',
  },
  'reveal.lockedBody': {
    ar: 'التوزيع الكامل هيظهر تلقائياً بعد 24 ساعة من موعد تبادل الهدايا.',
    en: 'The full list will unlock automatically 24 hours after the exchange time.',
    approved: false,
    category: 'reveal',
  },
  'reveal.countdownLabel': {
    ar: 'الوقت المتبقي على الكشف:',
    en: 'Countdown to Reveal:',
    approved: false,
    category: 'reveal',
  },
  'reveal.giver': {
    ar: 'المُهدي',
    en: 'Giver',
    approved: false,
    category: 'reveal',
  },
  'reveal.recipient': {
    ar: 'المُهدى إليه',
    en: 'Recipient',
    approved: false,
    category: 'reveal',
  },
  'reveal.forceBtn': {
    ar: 'كشف مبكر الآن',
    en: 'Reveal Early Now',
    approved: false,
    category: 'reveal',
  },
  'reveal.forceTitle': {
    ar: 'تأكيد الكشف العام المبكر',
    en: 'Oblige Early Public Reveal',
    approved: false,
    category: 'reveal',
  },
  'reveal.forcePrompt': {
    ar: 'أدخل كلمة مرور التحقق (SECRET SANTA) لفتح الكشف العام فوراً حتى قبل موعد التبادل. لا يمكن التراجع عن هذه الخطوة.',
    en: 'Enter the SECRET SANTA verification password to publish the public reveal immediately, even before the exchange date. This cannot be undone.',
    approved: false,
    category: 'reveal',
  },
  'reveal.forceSuccess': {
    ar: 'تم نشر الكشف العام للفعالية بنجاح!',
    en: 'Public reveal published successfully!',
    approved: false,
    category: 'reveal',
  },
  'share.copyMessage': {
    ar: 'نسخ رسالة المشاركة',
    en: 'Copy Share Text',
    approved: false,
    category: 'common',
  },

  // Secret Santa Rules
  'rules.title': {
    ar: '🎅 قوانين السيكريت سانتا',
    en: '🎅 Secret Santa Rules',
    approved: false,
    category: 'reveal',
  },
  'rules.1': {
    ar: 'ممنوع تقول لأي حد مين الشخص اللي طلعلك',
    en: "Don't tell anyone who you got.",
    approved: false,
    category: 'reveal',
  },
  'rules.2': {
    ar: 'ممنوع تبدّل الشخص اللي طلعلك مع أي حد.',
    en: "Don't swap your assigned person with anyone else.",
    approved: false,
    category: 'reveal',
  },
  'rules.3': {
    ar: 'خليك ملتزم بسعر الهديه اللي اتحدد.',
    en: 'Stick to the agreed gift budget.',
    approved: false,
    category: 'reveal',
  },
  'rules.4': {
    ar: 'اختار هدية مناسبة ولطيفة للشخص اللي طلعلك.',
    en: 'Choose a thoughtful and suitable gift for your assigned person.',
    approved: false,
    category: 'reveal',
  },
  'rules.5': {
    ar: 'التزم بموعد تسليم الهدايا.',
    en: 'Make sure to deliver your gift on time.',
    approved: false,
    category: 'reveal',
  },
  'rules.6': {
    ar: 'استمتع باللعبة ومتنساش إن الهدف إننا نفرّح بعض ❤️',
    en: 'Most importantly, have fun and remember that the goal is to make each other happy! ❤️',
    approved: false,
    category: 'reveal',
  },
  'rules.acceptBtn': {
    ar: 'موافق على القوانين وهلتزم بيها',
    en: 'I Accept the Rules',
    approved: false,
    category: 'reveal',
  },

  // Guess Your Secret Santa
  'guess.title': {
    ar: 'تخمين السيكريت سانتا 🎅',
    en: 'Guess Your Secret Santa 🎅',
    approved: false,
    category: 'reveal',
  },
  'guess.funIntro': {
    ar: 'يلا نشوف مين عنده هيقدر يعرف مين السيكريت سانتا بتاعه 👀',
    en: "Let's see who can figure out their Secret Santa 👀",
    approved: false,
    category: 'reveal',
  },
  'guess.question': {
    ar: 'مين تتوقع إنه السيكريت سانتا بتاعك؟',
    en: 'Who do you think is your Secret Santa?',
    approved: false,
    category: 'reveal',
  },
  'guess.submitBtn': {
    ar: 'تأكيد التخمين',
    en: 'Confirm Guess',
    approved: false,
    category: 'reveal',
  },
  'guess.submittedTitle': {
    ar: 'تم تسجيل تخمينك! نبقى نشوف بقى كنت صح ولا لأ 👀',
    en: "Your guess is locked in! Let's see if you got it right 👀",
    approved: false,
    category: 'reveal',
  },
  'guess.waitingSecret': {
    ar: 'تخمينك لسه في السر... استنى لحد ما النتايج تظهر!',
    en: 'Your guess is still a secret... wait until the official results are revealed!',
    approved: false,
    category: 'reveal',
  },
  'guess.yourGuessLabel': {
    ar: 'تخمينك:',
    en: 'Your Guess:',
    approved: false,
    category: 'reveal',
  },
  'guess.actualSantaLabel': {
    ar: 'السيكريت سانتا الحقيقي بتاعك:',
    en: 'Your Actual Secret Santa:',
    approved: false,
    category: 'reveal',
  },
  'guess.correctBadge': {
    ar: 'صح',
    en: 'Correct',
    approved: false,
    category: 'reveal',
  },
  'guess.wrongBadge': {
    ar: 'غلط',
    en: 'Wrong',
    approved: false,
    category: 'reveal',
  },
  'guess.noGuess': {
    ar: 'لم يخمّن',
    en: 'No guess',
    approved: false,
    category: 'reveal',
  },
  'guess.invalidLink': {
    ar: 'رابط التخمين غير صالح أو لم يعد متاحاً.',
    en: 'This guessing link is invalid or unavailable.',
    approved: false,
    category: 'reveal',
  },
  'guess.linkBtn': {
    ar: 'رابط التخمين',
    en: 'Guess Link',
    approved: false,
    category: 'draw',
  },
  'guess.guessedStatus': {
    ar: 'تم التخمين',
    en: 'Guessed',
    approved: false,
    category: 'draw',
  },
  'guess.notGuessedStatus': {
    ar: 'لم يخمّن بعد',
    en: 'Not guessed',
    approved: false,
    category: 'draw',
  },
  'guess.statsTitle': {
    ar: 'إحصائيات تخمين السيكريت سانتا',
    en: 'Guessing Statistics',
    approved: false,
    category: 'dashboard',
  },
  'guess.submittedCount': {
    ar: 'المشاركون الذين خمّنوا',
    en: 'Submitted Guesses',
    approved: false,
    category: 'dashboard',
  },
  'guess.pendingCount': {
    ar: 'لم يخمّنوا بعد',
    en: "Haven't Guessed Yet",
    approved: false,
    category: 'dashboard',
  },
  'guess.correctCount': {
    ar: 'تخمينات صحيحة',
    en: 'Correct Guesses',
    approved: false,
    category: 'dashboard',
  },
  'guess.wrongCount': {
    ar: 'تخمينات خاطئة',
    en: 'Incorrect Guesses',
    approved: false,
    category: 'dashboard',
  },
  'guess.accuracy': {
    ar: 'نسبة الدقة',
    en: 'Guessing Accuracy',
    approved: false,
    category: 'dashboard',
  },
  'guess.resultsTableTitle': {
    ar: 'نتائج التخمينات 👀',
    en: 'Guessing Results 👀',
    approved: false,
    category: 'reveal',
  },
  'guess.participantCol': {
    ar: 'المشارك',
    en: 'Participant',
    approved: false,
    category: 'reveal',
  },
  'guess.actualCol': {
    ar: 'السيكريت سانتا الحقيقي',
    en: 'Actual Secret Santa',
    approved: false,
    category: 'reveal',
  },
  'guess.guessCol': {
    ar: 'تخمينه',
    en: 'Their Guess',
    approved: false,
    category: 'reveal',
  },
  'guess.resultCol': {
    ar: 'النتيجة',
    en: 'Result',
    approved: false,
    category: 'reveal',
  },
  'guess.lockedUntilReveal': {
    ar: 'متاح بعد الكشف الرسمي فقط 🔒',
    en: 'Locked until official reveal 🔒',
    approved: false,
    category: 'security',
  },

  // Validation
  'val.requiredFields': {
    ar: 'يرجى ملء جميع الحقول المطلوبة',
    en: 'Please fill in all required fields',
    approved: false,
    category: 'validation',
  },
  'val.invalidDate': {
    ar: 'تاريخ أو وقت غير صالح',
    en: 'Invalid date or time',
    approved: false,
    category: 'validation',
  },
} as const satisfies Record<string, TranslationEntry>;

export type TranslationKey = keyof typeof TRANSLATION_DICTIONARY;
