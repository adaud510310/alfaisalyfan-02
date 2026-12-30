import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, BadgePercent, CircleDollarSign, House, KeyRound, LogOut, Menu, ShieldCheck, TicketCheck, Trophy, UserRound, WalletCards } from 'lucide-react';
import { supabase } from './lib/supabase';
import { CURRENT_SEASON, LOYALTY_MILESTONES, formatDate, getLoyaltyStatus, getMemberships, getStoreLinks, getWalletVouchers, matchesLabel, redeemActivationCode, saveChildDetails, ticketsLabel } from './lib/membership';

const navItems = [
  { id: 'home', label: 'الرئيسية', icon: House },
  { id: 'membership', label: 'عضويتي', icon: TicketCheck },
  { id: 'loyalty', label: 'ولاء العنابي', icon: Trophy },
  { id: 'activate', label: 'تفعيل بطاقة', icon: KeyRound },
  { id: 'wallet', label: 'المحفظة', icon: WalletCards },
  { id: 'profile', label: 'حسابي', icon: UserRound },
];

// فئات عضوية الفيصلي لموسم 2026/2027 (المعتمدة من النادي).
// highlights تظهر على البطاقة، وbenefits القائمة الكاملة.
const tiers = [
  {
    slug: 'cub',
    name: 'شبل العنابي',
    label: 'عضوية الأطفال',
    price: '390',
    discount: '10%',
    highlights: [
      '10 زيارات للمسبح مع تعليم السباحة وكرة القدم',
      '5 تذاكر لمباريات الفيصلي على أرضه',
      'صورة تذكارية مع أحد لاعبي الفريق الأول',
      'خصم 10% على متجر النادي',
    ],
    benefits: [
      'بطاقة عضوية باسم الشبل.',
      '10 زيارات للمسبح مع تعليم أساسيات السباحة مع مدرب متخصص، وممارسة كرة القدم في الملعب المخصص بالنادي.',
      'هدية ترحيبية.',
      '5 تذاكر في المنصة الموحدة لحضور مباريات الفيصلي في دوري روشن السعودي على أرضه.',
      'خصم 10% على متجر النادي.',
      'خصم 10% على الأكاديميات الشريكة مع النادي.',
      'صورة تذكارية مع أحد لاعبي الفريق الأول.',
      'فرصة الدخول في سحوبات الجوائز خلال المباريات.',
      'فرصة مرافقة لاعبي الفريق إلى أرضية الملعب وفق الاشتراطات والضوابط المعتمدة.',
    ],
  },
  {
    slug: 'annabi',
    name: 'العنابي',
    label: 'عضوية موسمية',
    price: '1,000',
    discount: '15%',
    featured: true,
    highlights: [
      'أولوية شراء تذاكر المباريات',
      '5 تذاكر في المنصة الموحدة + 5 تذاكر في منصة سيلفر',
      'اشتراك 6 أشهر في صالة النادي الرياضية',
      'خصم 15% على متجر النادي',
    ],
    benefits: [
      'بطاقة عضوية.',
      'هدية ترحيبية.',
      'أولوية شراء تذاكر المباريات.',
      '5 تذاكر مجانية في المنصة الموحدة خلال الموسم للمباريات التي يحددها النادي.',
      '5 تذاكر مجانية في منصة سيلفر خلال الموسم للمباريات التي يحددها النادي.',
      'خصم 15% على متجر النادي.',
      'اشتراك لمدة 6 أشهر في صالة النادي الرياضية.',
      'دعوة لحضور أحد تدريبات الفريق الأول خلال الموسم.',
      'أولوية حضور فعاليات النادي.',
      'المشاركة في السحوبات على الجوائز المقدمة من النادي.',
      'فرصة الدخول في سحوبات الجوائز خلال المباريات.',
    ],
  },
  {
    slug: 'elite',
    name: 'نخبة العنابي',
    label: 'عضوية النخبة',
    price: '3,000',
    discount: '20%',
    highlights: [
      'تذكرة موسمية بمقعد مخصص في منصة سيلفر',
      'قميص الفيصلي الرسمي موقّع من اللاعبين',
      'اشتراك سنة في صالة النادي الرياضية',
      'خصم 20% على متجر النادي',
    ],
    benefits: [
      'بطاقة عضوية.',
      'هدية ترحيبية مميزة.',
      '10 تذاكر مجانية في المنصة الموحدة خلال الموسم للمباريات التي يحددها النادي.',
      'تذكرة موسمية في منصة سيلفر بمقعد مخصص لنخبة الفيصلي لجميع مباريات دوري روشن السعودي المقامة على أرض الفيصلي.',
      'تذكرة في منصة سيلفر لمباريات كأس خادم الحرمين الشريفين المقامة على أرض الفيصلي.',
      'قميص الفيصلي الرسمي موقّع من اللاعبين.',
      'خصم 20% على متجر النادي.',
      'اشتراك لمدة سنة في صالة النادي الرياضية.',
      'دعوتان لحضور تدريبات الفريق الأول خلال الموسم بحد أقصى 4 ضيوف.',
      'دعوات لحضور فعاليات النادي وحفلات الإطلاق والاحتفالات.',
      'صورة تذكارية مع الفريق الأول.',
      'هدية سنوية خاصة من النادي.',
      'إدراج اسم العضو ضمن صفحة أعضاء النخبة في الموقع الإلكتروني للنادي بناءً على رغبته.',
      'قناة تواصل مخصصة لخدمة أعضاء الفئة.',
    ],
  },
];

function App() {
  const [activeView, setActiveView] = useState('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [membership, setMembership] = useState(null);
  const [cubs, setCubs] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [loyalty, setLoyalty] = useState({ attended: [], rewards: [] });
  const [authIssue, setAuthIssue] = useState('');
  const [selectedTier, setSelectedTier] = useState(null);
  const [paymentMessage, setPaymentMessage] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(() => new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type') === 'recovery');
  // Admin role must come from app_metadata, which only a server (service role /
  // Supabase dashboard) can write. user_metadata is client-editable via
  // supabase.auth.updateUser({ data }), so it must never gate admin access.
  // This client-side check only hides/shows UI; Supabase RLS on
  // membership_tiers / subscriptions / wallet_vouchers must independently
  // enforce the same admin check on every write.
  const isAdmin = user?.app_metadata?.role === 'admin';
  const [storeLinks, setStoreLinks] = useState({});
  const [dataVersion, setDataVersion] = useState(0);
  const [authScreen, setAuthScreen] = useState('landing');
  const [authMode, setAuthMode] = useState('login');

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    setRecoveryMode(hashParams.get('type') === 'recovery');
    if (hashParams.get('error_code') === 'otp_expired') {
      setAuthIssue('رابط تفعيل البريد منتهي أو غير صالح. اطلب رسالة تفعيل جديدة من الأسفل.');
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (!supabase) return undefined;

    // onAuthStateChange fires INITIAL_SESSION on subscribe, so getSession() is
    // not needed. No Supabase calls run inside this callback (it holds the auth
    // lock and can deadlock); data loading happens in the effect below.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setActiveView('home');
        setAuthScreen('landing');
      }
    });

    getStoreLinks()
      .then(setStoreLinks)
      .catch((error) => console.error('تعذر تحميل روابط المتجر:', error));

    return () => listener.subscription.unsubscribe();
  }, []);

  // Load the member's data whenever the signed-in user changes, or after an
  // activation (dataVersion bump). Stale responses are ignored.
  const userId = user?.id;
  useEffect(() => {
    if (!supabase) return undefined;
    let stale = false;

    const clearUserData = () => {
      setMembership(null);
      setCubs([]);
      setVouchers([]);
      setLoyalty({ attended: [], rewards: [] });
    };

    if (!userId) {
      clearUserData();
      return undefined;
    }

    Promise.all([getMemberships(userId), getWalletVouchers(userId), getLoyaltyStatus(userId)])
      .then(([membershipsData, voucherData, loyaltyData]) => {
        if (stale) return;
        setMembership(membershipsData.primary);
        setCubs(membershipsData.cubs);
        setVouchers(voucherData ?? []);
        setLoyalty(loyaltyData);
      })
      .catch((error) => {
        if (stale) return;
        console.error('تعذر تحميل بيانات العضوية:', error);
        clearUserData();
      });

    return () => { stale = true; };
  }, [userId, dataVersion]);

  if (recoveryMode) return <ResetPasswordPage />;

  if (supabase && authReady && !user) {
    if (authScreen === 'auth') {
      return <AuthPage initialMessage={authIssue} defaultMode={authMode} onBack={() => setAuthScreen('landing')} />;
    }

    return <PublicLandingPage onOpenAuth={(mode) => {
      setAuthMode(mode);
      setAuthScreen('auth');
    }} />;
  }

  const navigate = (view) => {
    setActiveView(view);
    setMenuOpen(false);
  };

  const chooseTier = (tier) => {
    setPaymentMessage('');
    setSelectedTier(tier);
  };

  const closeTierModal = () => setSelectedTier(null);

  // الدفع يتم في متجر زد. إذا لم يُضبط رابط المنتج للباقة بعد، نعرض رسالة تجريبية.
  const continueToStore = () => {
    const url = storeLinks[selectedTier?.slug];
    if (!url) {
      setPaymentMessage('الشراء من المتجر غير متاح لهذه الباقة بعد. يرجى المحاولة لاحقًا.');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    setPaymentMessage('فُتح متجر الفيصلي في نافذة جديدة. بعد إتمام الدفع تُفعَّل عضويتك تلقائيًا، أو يصلك كود تفعيل تدخله في صفحة «تفعيل بطاقة».');
  };


  const logout = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand"><span className="brand-mark brand-logo-wrap"><img src="/images/club-logo.svg" alt="شعار النادي" className="brand-logo" /></span><div><small>عضوية النادي الرسمية</small></div></div>
        <div className="club-stamp"><span>AL FAISALY</span><b>FC</b><small>EST. 1954</small></div>
        <nav>
          {navItems.map(({ id, label, icon: Icon }) => (
            <button className={activeView === id ? 'nav-item active' : 'nav-item'} onClick={() => navigate(id)} key={id}>
              <Icon size={18} /><span>{label}</span>{id === 'wallet' && vouchers.length > 0 && <em>{vouchers.length}</em>}
            </button>
          ))}
          {isAdmin && <button className={activeView === 'admin' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('admin')}><ShieldCheck size={18} /><span>لوحة الإدارة</span></button>}
          <button className="nav-item sidebar-logout" onClick={logout}><LogOut size={18} /><span>تسجيل الخروج</span></button>
        </nav>
      </aside>

      <main className="content">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="فتح القائمة"><Menu /></button>
          <div className="breadcrumb"><button className="home-return" onClick={() => navigate('home')}><House size={16} />الرئيسية</button>{activeView !== 'home' && <><span>/</span><b>{activeView === 'admin' ? 'لوحة الإدارة' : navItems.find((item) => item.id === activeView)?.label}</b></>}</div>
          <div className="profile"><span className="avatar">{(user?.user_metadata?.full_name || user?.email || 'م').charAt(0).toUpperCase()}</span><div><strong>{user?.user_metadata?.full_name || 'عضو فيصلاوي'}</strong><small>{user?.email}</small></div></div>
        </header>

        {activeView === 'home' && <Home onMembership={() => navigate('membership')} onSelectTier={chooseTier} />}
        {activeView === 'membership' && <Membership membership={membership} cubs={cubs} onCubSaved={() => setDataVersion((version) => version + 1)} onSelectTier={chooseTier} isDemo={!supabase} />}
        {activeView === 'activate' && <ActivateCard onActivated={() => setDataVersion((version) => version + 1)} onGoToMembership={() => navigate('membership')} />}
        {activeView === 'loyalty' && <LoyaltyPage loyalty={loyalty} isDemo={!supabase} />}
        {activeView === 'wallet' && <Wallet vouchers={vouchers} isDemo={!supabase} />}
        {activeView === 'profile' && <Profile user={user} />}
        {activeView === 'admin' && (isAdmin ? <AdminDashboard /> : <AdminAccessDenied />)}
      </main>
      {selectedTier && <TierModal tier={selectedTier} storeUrl={storeLinks[selectedTier.slug]} userEmail={user?.email} onClose={closeTierModal} onContinue={continueToStore} paymentMessage={paymentMessage} />}
    </div>
  );
}

function PublicLandingPage({ onOpenAuth }) {
  const quickLinks = [
    { label: 'الموقع', href: 'https://alfaisalyfc.net/', icon: '🌐' },
    { label: 'المتجر', href: 'https://store.alfaisalyfc.net/', icon: '🛍️' },
    { label: 'تذاكر', href: 'https://webook.com/ar/search?q=الفيصلي', icon: '🎫' },
  ];

  const publicTierCards = <section className="public-tiers"><div className="section-heading"><div><span className="eyebrow">اختر مستوى انتمائك</span><h2>أسعار العضويات</h2></div><span>ثلاث باقات. شغف واحد.</span></div><div className="tier-grid">{tiers.map((tier) => <TierCard tier={tier} key={tier.slug}><button className="outline-button" onClick={() => onOpenAuth('signup')}>ابدأ عضويتك <ArrowLeft size={16} /></button></TierCard>)}</div></section>;

  useEffect(() => {
    const stats = document.querySelector('.landing-stats');
    if (!stats) return undefined;
    const mount = document.createElement('div');
    mount.className = 'public-tier-mount';
    stats.parentNode.insertBefore(mount, stats);
    const root = createRoot(mount);
    root.render(publicTierCards);
    const heroMembershipButton = document.querySelector('.hero-actions .primary-button');
    const scrollToTiers = () => mount.scrollIntoView({ behavior: 'smooth' });
    heroMembershipButton?.addEventListener('click', scrollToTiers);
    return () => {
      heroMembershipButton?.removeEventListener('click', scrollToTiers);
      root.unmount();
      mount.remove();
    };
  }, []);

  useEffect(() => {
    const quickLinksBar = document.querySelector('.landing-actions .quick-links-bar');
    const actions = quickLinksBar?.parentElement;
    if (!quickLinksBar || !actions) return undefined;

    quickLinksBar.setAttribute('role', 'button');
    quickLinksBar.setAttribute('tabindex', '0');
    quickLinksBar.setAttribute('aria-label', 'فتح قائمة الروابط السريعة');
    const toggleMenu = (event) => {
      if (event.target.closest('a')) return;
      actions.classList.toggle('menu-open');
      quickLinksBar.setAttribute('aria-expanded', actions.classList.contains('menu-open'));
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleMenu(event);
      }
    };
    quickLinksBar.addEventListener('click', toggleMenu);
    quickLinksBar.addEventListener('keydown', handleKeyDown);
    return () => {
      quickLinksBar.removeEventListener('click', toggleMenu);
      quickLinksBar.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return <div className="public-shell"><div style={{ maxWidth: 1180, margin: '0 auto', padding: '0 5%' }}><header className="landing-header"><div className="landing-brand"><span className="brand-mark brand-logo-wrap"><img src="/images/club-logo.svg" alt="شعار النادي" className="brand-logo" /></span><div><small>عضوية النادي الرسمية</small></div></div><div className="landing-actions"><div className="quick-links-bar">{quickLinks.map((link) => <a key={link.label} href={link.href} target="_blank" rel="noreferrer" className="quick-link-item"><span>{link.icon}</span><span>{link.label}</span></a>)} </div><button className="ghost-button" onClick={() => onOpenAuth('login')}>تسجيل الدخول</button><button className="primary-button" onClick={() => onOpenAuth('signup')}>إنشاء حساب</button></div></header><main className="landing-main"><section className="hero"><div><span className="eyebrow light">عضوية الفيصلي الرسمية</span><h1>كن جزءًا من<br /><strong>قصة الفيصلي</strong></h1><p>عضويتك تقرّبك من النادي، تمنحك صوتًا، وتكافئ انتماءك في كل لحظة.</p><div className="hero-actions"><button className="primary-button" onClick={() => onOpenAuth('signup')}>اكتشف العضويات <ArrowLeft size={18} /></button><button className="secondary-button" onClick={() => onOpenAuth('login')}>دخول حساب موجود</button></div></div><div className="hero-crest"><span>AL FAISALY</span><b>FC</b><small>EST. 1954</small></div></section><div className="landing-stats"><div><strong>3</strong><span>فئات عضوية</span></div><div><strong>+30</strong><span>ميزة للأعضاء</span></div><div><strong>5</strong><span>مباريات لأول مكافأة ولاء</span></div></div><section className="steps-section"><div className="section-heading"><div><span className="eyebrow">كيف تبدأ</span><h2>رحلة العضوية السريعة</h2></div></div><div className="steps-grid"><article className="step-card"><span>1</span><h3>أنشئ حسابك</h3><p>سجل بياناتك في دقائق فقط.</p></article><article className="step-card"><span>2</span><h3>اختر عضويتك</h3><p>اختَر الباقة المناسبة لشغفك.</p></article><article className="step-card"><span>3</span><h3>استمتع بالمزايا</h3><p>احصل على الخصومات والتذاكر ومكافآت ولاء العنابي.</p></article></div></section><section className="landing-cta"><div><span className="eyebrow">أعِد اكتشاف ناديك</span><h2>انضم إلى عائلة فيصلاوي اليوم.</h2></div><button className="primary-button" onClick={() => onOpenAuth('signup')}>ابدأ عضويتك <ArrowLeft size={18} /></button></section><section className="faisaly-sponsors"><h3 className="sponsors-title"> شركاء النجاح</h3><div className="sponsors-container"><img src="/images/002.png" alt="رعاة نادي الفيصلي السعودي" className="sponsors-image" /></div></section><footer className="faisaly-footer"><div className="faisaly-footer-content"><div className="faisaly-footer-col"><h3>عن نادي الفيصلي السعودي</h3><p>تأسس نادي الفيصلي السعودي (العنابي) عام 1954م في مدينة حرمة بمحافظة المجمعة. يُعد النادي رمزاً رياضياً وثقافياً واجتماعياً بارزاً في المملكة العربية السعودية.</p><div className="faisaly-social-icons"><a href="https://x.com/alfaisaly" target="_blank" rel="noreferrer" className="faisaly-social-icon x-link"><i className="fa-brands fa-x-twitter"></i></a><a href="https://www.instagram.com/alfaisalyfc/" target="_blank" rel="noreferrer" className="faisaly-social-icon instagram-link"><i className="fa-brands fa-instagram"></i></a><a href="https://www.facebook.com/alfaisaly1954" target="_blank" rel="noreferrer" className="faisaly-social-icon facebook-link"><i className="fa-brands fa-facebook-f"></i></a><a href="https://www.youtube.com/@alfaisalyfc1" target="_blank" rel="noreferrer" className="faisaly-social-icon youtube-link"><i className="fa-brands fa-youtube"></i></a></div></div><div className="faisaly-footer-col"><h3>روابط سريعة</h3><ul className="faisaly-footer-links"><li><a href="https://alfaisalyfc.net/" target="_blank" rel="noreferrer"><i className="fa-solid fa-arrow-left"></i> الموقع الرسمي للنادي</a></li><li><a href="https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D9%86%D8%A7%D8%AF%D9%8A_%D8%A7%D9%84%D9%81%D9%8A%D8%B5%D9%84%D9%8A_(%D8%A7%D9%84%D8%B3%D8%B9%D9%88%D8%AF%D9%8A%D8%A9)" target="_blank" rel="noreferrer"><i className="fa-solid fa-arrow-left"></i> صفحة النادي على ويكيبيديا</a></li><li><a href="#quran"><i className="fa-solid fa-arrow-left"></i> بداية السورة</a></li></ul></div><div className="faisaly-footer-col"><h3>فضل قراءة سورة الكهف</h3><p>عن أبي سعيد الخدري رضي الله عنه أن النبي صلى الله عليه وسلم قال: «من قرأ سورة الكهف في يوم الجمعة أضاء له من النور ما بين الجمعتين» (رواه الحاكم).</p></div></div><div className="faisaly-footer-bottom">جميع الحقوق محفوظة &copy; 2026 | تحت إشراف محبي <a href="https://alfaisalyfc.net/" target="_blank" rel="noreferrer">نادي الفيصلي السعودي (العنابي)</a></div></footer></main></div></div>;
}

function AuthPage({ initialMessage = '', defaultMode = 'login', onBack }) {
  const [mode, setMode] = useState(defaultMode);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [status, setStatus] = useState({ type: initialMessage ? 'error' : '', message: initialMessage });
  const [loading, setLoading] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(Boolean(initialMessage));

  const updateField = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setStatus({ type: '', message: '' });
    setNeedsConfirmation(false);

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: { full_name: form.name },
            emailRedirectTo: window.location.origin,
          },
        });

        if (error) throw error;
        setStatus({
          type: 'success',
          message: data.session ? 'تم إنشاء حسابك بنجاح.' : 'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتفعيل الحساب.',
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        });

        if (error) throw error;
      }
    } catch (error) {
      const message = error.message || 'تعذر إتمام العملية.';
      setNeedsConfirmation(message.toLowerCase().includes('email not confirmed'));
      setStatus({ type: 'error', message });
    } finally {
      setLoading(false);
    }
  };

  const resendConfirmation = async () => {
    setLoading(true);
    const { error } = await supabase.auth.resend({ type: 'signup', email: form.email });
    setStatus(error
      ? { type: 'error', message: error.message }
      : { type: 'success', message: 'تم إرسال رسالة تفعيل جديدة إلى بريدك.' });
    setLoading(false);
  };

  return <main className="auth-page">
    <section className="auth-panel">
      {onBack && <button className="auth-home-button" type="button" onClick={onBack}><House size={17} />العودة إلى الصفحة الرئيسية</button>}
      <div className="auth-brand"><span className="brand-mark brand-logo-wrap"><img src="/images/club-logo.svg" alt="شعار النادي" className="brand-logo" /></span><div><small>عضوية النادي الرسمية</small></div></div>
      <div className="auth-heading"><span className="eyebrow">مرحبًا بك في عائلة الفيصلي</span><h1>{mode === 'signup' ? 'أنشئ عضويتك' : 'تسجيل الدخول'}</h1><p>{mode === 'signup' ? 'ابدأ رحلتك مع النادي واستمتع بمزايا عضويتك.' : 'أدخل بياناتك للوصول إلى عضويتك ومكافآتك.'}</p></div>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'signup' && <label>الاسم الكامل<input name="name" value={form.name} onChange={updateField} placeholder="الاسم الكامل" required /></label>}
        <label>البريد الإلكتروني<input name="email" type="email" value={form.email} onChange={updateField} placeholder="name@example.com" dir="ltr" required /></label>
        <label>كلمة المرور<input name="password" type="password" value={form.password} onChange={updateField} placeholder="••••••••" minLength="6" dir="ltr" required /></label>
        <button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? 'جارٍ التنفيذ...' : mode === 'signup' ? 'إنشاء الحساب' : 'دخول إلى عضويتي'} <ArrowLeft size={18} /></button>
      </form>
      {status.message && <p className={`auth-status ${status.type}`}>{status.message}</p>}
      {needsConfirmation && <button className="auth-resend" onClick={resendConfirmation} disabled={loading || !form.email}>إعادة إرسال رسالة التفعيل</button>}
      <div className="auth-switch">{mode === 'signup' ? 'لديك حساب بالفعل؟' : 'ليس لديك حساب؟'} <button onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setStatus({ type: '', message: '' }); }}>{mode === 'signup' ? 'سجل الدخول' : 'أنشئ حسابًا'}</button></div>
    </section>
    <aside className="auth-aside"><span className="eyebrow light">عضوية الفيصلي الرسمية</span><h2>كن جزءًا من<br /><strong>قصة الفيصلي</strong></h2><p>عضويتك تقرّبك من النادي، تمنحك صوتًا، وتكافئ انتماءك في كل لحظة.</p><div className="hero-crest"><span>AL FAISALY</span><b>FC</b><small>EST. 1954</small></div></aside>
  </main>;
}

function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (password.length < 6) {
      setStatus({ type: 'error', message: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.' });
      return;
    }
    if (password !== confirmation) {
      setStatus({ type: 'error', message: 'كلمتا المرور غير متطابقتين.' });
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setStatus(error
      ? { type: 'error', message: error.message }
      : { type: 'success', message: 'تم تحديث كلمة المرور. يمكنك الآن تسجيل الدخول.' });
    if (!error) window.history.replaceState(null, '', window.location.pathname);
    setLoading(false);
  };

  return <main className="auth-page"><section className="auth-panel"><div className="auth-brand"><span className="brand-mark">ف</span><div><strong>فيصلاوي</strong><small>عضوية النادي الرسمية</small></div></div><div className="auth-heading"><span className="eyebrow">استعادة الحساب</span><h1>أنشئ كلمة مرور جديدة</h1><p>اختر كلمة مرور جديدة لحماية حسابك.</p></div><form className="auth-form" onSubmit={submit}><label>كلمة المرور الجديدة<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength="6" required dir="ltr" /></label><label>تأكيد كلمة المرور<input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength="6" required dir="ltr" /></label><button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور'} <ArrowLeft size={18} /></button></form>{status.message && <p className={`auth-status ${status.type}`}>{status.message}</p>}<button className="auth-switch-button" onClick={() => { window.history.replaceState(null, '', window.location.pathname); window.location.reload(); }}>العودة إلى تسجيل الدخول</button></section><aside className="auth-aside"><span className="eyebrow light">حسابك مع الفيصلي</span><h2>أمانك<br /><strong>أولويتنا</strong></h2><p>استخدم كلمة مرور قوية ولا تشارك رابط الاستعادة مع أي شخص.</p><div className="hero-crest"><span>AL FAISALY</span><b>FC</b><small>EST. 1954</small></div></aside></main>;
}

function Profile({ user }) {
  const [name, setName] = useState(user?.user_metadata?.full_name ?? '');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ data: { full_name: name } });
    setStatus(error ? error.message : 'تم حفظ بياناتك بنجاح.');
    setSaving(false);
  };

  const logout = async () => {
    await supabase.auth.signOut();
  };

  return <div className="page-wrap"><div className="page-title"><span className="eyebrow">الحساب</span><h1>ملفي الشخصي</h1><p>إدارة بياناتك المرتبطة بعضوية الفيصلي.</p></div><div className="profile-layout"><form className="profile-card" onSubmit={saveProfile}><div className="profile-card-heading"><span className="profile-large-avatar">{(name || user?.email || 'م').charAt(0).toUpperCase()}</span><div><h2>{name || 'عضو فيصلاوي'}</h2><p>{user?.email}</p></div></div><label>الاسم الكامل<input value={name} onChange={(event) => setName(event.target.value)} placeholder="اكتب اسمك الكامل" /></label><label>البريد الإلكتروني<input value={user?.email ?? ''} readOnly dir="ltr" /></label><button className="primary-button" type="submit" disabled={saving}>{saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}</button>{status && <p className="profile-status">{status}</p>}</form><div className="profile-card account-summary"><span className="eyebrow">معلومات الحساب</span><div><b>تاريخ التسجيل</b><span>{user?.created_at ? new Date(user.created_at).toLocaleDateString('ar-SA') : 'غير متاح'}</span></div><div><b>حالة البريد</b><span className="verified">مفعّل</span></div><button className="logout-button" type="button" onClick={logout}><LogOut size={17} /> تسجيل الخروج</button></div></div></div>;
}

function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [tiersData, setTiersData] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [zidOrders, setZidOrders] = useState([]);
  const [activationCodes, setActivationCodes] = useState([]);
  const [cardsError, setCardsError] = useState('');
  const [newVoucher, setNewVoucher] = useState({ userId: '', code: '', value: '', expiresAt: '' });
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [tiersResult, subscriptionsResult, vouchersResult] = await Promise.all([
        supabase.from('membership_tiers').select('*').order('price'),
        supabase.from('subscriptions').select('id,user_id,status,starts_at,ends_at,tier_id,is_child,member_name,membership_tiers(name,price)').order('created_at', { ascending: false }),
        supabase.from('wallet_vouchers').select('*').order('created_at', { ascending: false }),
      ]);

      if (tiersResult.error || subscriptionsResult.error || vouchersResult.error) {
        setStatus(tiersResult.error?.message || subscriptionsResult.error?.message || vouchersResult.error?.message || 'تعذر تحميل بيانات لوحة الإدارة.');
        return;
      }
      setTiersData(tiersResult.data ?? []);
      setSubscriptions(subscriptionsResult.data ?? []);
      setVouchers(vouchersResult.data ?? []);

      // بطاقات زد تُحمَّل منفصلة حتى لا تتعطل اللوحة إذا لم تُطبَّق migration زد بعد.
      const [ordersResult, codesResult] = await Promise.all([
        supabase.from('zid_orders').select('zid_order_id,status,payment_status,customer_name,customer_email,customer_mobile,matched_user_id,error,created_at').order('created_at', { ascending: false }).limit(100),
        supabase.from('activation_codes').select('code,tier_slug,status,zid_order_id,redeemed_at').order('created_at', { ascending: false }).limit(500),
      ]);
      setCardsError(ordersResult.error?.message || codesResult.error?.message || '');
      setZidOrders(ordersResult.data ?? []);
      setActivationCodes(codesResult.data ?? []);
    } catch (error) {
      setStatus(error.message || 'تعذر الاتصال بقاعدة البيانات.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAdminData(); }, []);

  const updateTier = async (tier) => {
    const { error } = await supabase.from('membership_tiers').update({ price: Number(tier.price), voucher_value: Number(tier.voucher_value), discount_percent: Number(tier.discount_percent), zid_product_id: tier.zid_product_id?.trim() || null, zid_product_url: tier.zid_product_url?.trim() || null }).eq('id', tier.id);
    setStatus(error ? error.message : 'تم تحديث الباقة والأسعار.');
    if (!error) loadAdminData();
  };

  const createVoucher = async (event) => {
    event.preventDefault();
    const { error } = await supabase.from('wallet_vouchers').insert({ user_id: newVoucher.userId, code: newVoucher.code, title: 'قسيمة إدارية', value: Number(newVoucher.value), expires_at: newVoucher.expiresAt, status: 'available' });
    setStatus(error ? error.message : 'تم إنشاء القسيمة بنجاح.');
    if (!error) {
      setNewVoucher({ userId: '', code: '', value: '', expiresAt: '' });
      loadAdminData();
    }
  };

  const metric = (label, value, icon) => <div className="admin-metric"><span>{icon}</span><small>{label}</small><strong>{value}</strong></div>;
  return <div className="page-wrap admin-page"><div className="page-title"><span className="eyebrow">إدارة المنصة</span><h1>لوحة تحكم الإدارة</h1><p>إدارة الأعضاء والباقات والاشتراكات والقسائم من مكان واحد.</p></div>{loading && <p className="admin-status">جارٍ تحميل بيانات الإدارة...</p>}<div className="admin-metrics">{metric('الباقات', tiersData.length, <TicketCheck size={19} />)}{metric('الاشتراكات', subscriptions.length, <ShieldCheck size={19} />)}{metric('القسائم', vouchers.length, <WalletCards size={19} />)}{metric('قيمة الباقات', `${tiersData.reduce((sum, tier) => sum + Number(tier.price || 0), 0)} ر.س`, <CircleDollarSign size={19} />)}</div><div className="admin-tabs">{[['overview', 'نظرة عامة'], ['members', 'الأعضاء والاشتراكات'], ['tiers', 'الباقات والأسعار'], ['vouchers', 'إنشاء القسائم'], ['cards', 'بطاقات زد'], ['loyalty', 'ولاء العنابي']].map(([id, label]) => <button className={tab === id ? 'admin-tab active' : 'admin-tab'} onClick={() => setTab(id)} key={id}>{label}</button>)}</div>{status && <p className="admin-status">{status}</p>}{tab === 'overview' && <div className="admin-panel"><h2>ملخص المنصة</h2><p>استخدم التبويبات لإدارة بيانات العضوية. العمليات هنا تعتمد على صلاحيات Supabase وRLS.</p><div className="admin-quick-actions"><button onClick={() => setTab('tiers')}>إدارة الأسعار <ArrowLeft size={16} /></button><button onClick={() => setTab('vouchers')}>إنشاء قسيمة <ArrowLeft size={16} /></button></div></div>}{tab === 'members' && <div className="admin-panel"><h2>الأعضاء والاشتراكات</h2><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>المستخدم</th><th>الباقة</th><th>الحالة</th><th>الانتهاء</th></tr></thead><tbody>{subscriptions.map((subscription) => <tr key={subscription.id}><td dir="ltr">{subscription.user_id?.slice(0, 8) ?? 'غير معروف'}...</td><td>{subscription.membership_tiers?.name ?? `باقة #${subscription.tier_id}`}{subscription.is_child && <small className="cub-admin-name">{subscription.member_name ? `الشبل: ${subscription.member_name}` : 'اسم الشبل لم يُدخل بعد'}</small>}</td><td><span className="admin-chip">{subscription.status}</span></td><td>{formatDate(subscription.ends_at)}</td></tr>)}</tbody></table>{!subscriptions.length && <p className="admin-empty">لا توجد اشتراكات مسجلة.</p>}</div></div>}{tab === 'tiers' && <div className="admin-panel"><h2>الباقات والأسعار</h2><div className="admin-tier-list">{tiersData.map((tier) => <div className="admin-tier-row" key={tier.id}><strong>{tier.name}</strong><label>السعر<input type="number" value={tier.price} onChange={(event) => setTiersData(tiersData.map((item) => item.id === tier.id ? { ...item, price: event.target.value } : item))} /></label><label>الخصم %<input type="number" value={tier.discount_percent} onChange={(event) => setTiersData(tiersData.map((item) => item.id === tier.id ? { ...item, discount_percent: event.target.value } : item))} /></label><label>رقم المنتج في زد<input value={tier.zid_product_id ?? ''} onChange={(event) => setTiersData(tiersData.map((item) => item.id === tier.id ? { ...item, zid_product_id: event.target.value } : item))} dir="ltr" placeholder="123456" /></label><label>رابط المنتج<input type="url" value={tier.zid_product_url ?? ''} onChange={(event) => setTiersData(tiersData.map((item) => item.id === tier.id ? { ...item, zid_product_url: event.target.value } : item))} dir="ltr" placeholder="https://store.example.com/products/..." /></label><button className="outline-button" onClick={() => updateTier(tier)}>حفظ</button></div>)}</div></div>}{tab === 'vouchers' && <div className="admin-panel"><h2>إنشاء قسيمة لمستخدم</h2><form className="admin-voucher-form" onSubmit={createVoucher}><label>معرف المستخدم<input value={newVoucher.userId} onChange={(event) => setNewVoucher({ ...newVoucher, userId: event.target.value })} placeholder="UUID" required dir="ltr" /></label><label>رمز القسيمة<input value={newVoucher.code} onChange={(event) => setNewVoucher({ ...newVoucher, code: event.target.value })} placeholder="FAISALY-200" required dir="ltr" /></label><label>القيمة<input type="number" value={newVoucher.value} onChange={(event) => setNewVoucher({ ...newVoucher, value: event.target.value })} required /></label><label>تاريخ الانتهاء<input type="date" value={newVoucher.expiresAt} onChange={(event) => setNewVoucher({ ...newVoucher, expiresAt: event.target.value })} required /></label><button className="primary-button" type="submit">إنشاء القسيمة <ArrowLeft size={17} /></button></form></div>}{tab === 'loyalty' && <LoyaltyAdminPanel />}{tab === 'cards' && <ZidCardsPanel orders={zidOrders} codes={activationCodes} error={cardsError} onRefresh={loadAdminData} />}</div>;
}

const zidOrderStatusLabels = {
  received: 'مستلم',
  pending: 'بانتظار الدفع',
  ignored: 'ليس بطاقة عضوية',
  activated: 'فُعّل تلقائيًا',
  activated_with_codes: 'فُعّل + أكواد',
  codes_issued: 'أكواد بانتظار الإرسال',
  revoked: 'ملغى / مسترجع',
};
const codeStatusLabels = { available: 'غير مستخدم', redeemed: 'مستخدم', void: 'ملغى' };

function ZidCardsPanel({ orders, codes, error, onRefresh }) {
  const [copied, setCopied] = useState('');
  const codesByOrder = codes.reduce((map, code) => {
    (map[code.zid_order_id] ??= []).push(code);
    return map;
  }, {});
  const waiting = orders.filter((order) => order.status === 'codes_issued' || order.status === 'activated_with_codes').length;

  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      setCopied('');
    }
  };

  return <div className="admin-panel">
    <div className="cards-panel-head"><h2>بطاقات العضوية من متجر زد</h2><button className="outline-button" onClick={onRefresh}>تحديث</button></div>
    <p className="admin-help">الطلبات التي لم يُعثر فيها على حساب بنفس البريد تصدر لها أكواد تفعيل. أرسل الكود للعميل (واتساب أو بريد) ليدخله في صفحة «تفعيل بطاقة».{waiting > 0 && <b> طلبات بها أكواد: {waiting}</b>}</p>
    {error && <p className="admin-status">تعذر تحميل بيانات زد: {error}. تأكد من تطبيق ملف migration الخاص بزد.</p>}
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>الطلب</th><th>العميل</th><th>الحالة</th><th>أكواد التفعيل</th><th>التاريخ</th></tr></thead><tbody>
      {orders.map((order) => <tr key={order.zid_order_id}>
        <td dir="ltr">#{order.zid_order_id}</td>
        <td><div>{order.customer_name || '—'}</div><small dir="ltr">{order.customer_email || ''}{order.customer_mobile ? ` · ${order.customer_mobile}` : ''}</small></td>
        <td><span className="admin-chip">{zidOrderStatusLabels[order.status] ?? order.status}</span>{order.error && <small className="cards-error">{order.error}</small>}</td>
        <td>{(codesByOrder[order.zid_order_id] ?? []).map((code) => <div className="cards-code" key={code.code}><code dir="ltr">{code.code}</code><span>{codeStatusLabels[code.status] ?? code.status}</span>{code.status === 'available' && <button type="button" onClick={() => copy(code.code)}>{copied === code.code ? 'تم النسخ' : 'نسخ'}</button>}</div>)}</td>
        <td>{formatDate(order.created_at)}</td>
      </tr>)}
    </tbody></table>{!orders.length && !error && <p className="admin-empty">لا توجد طلبات من زد بعد.</p>}</div>
  </div>;
}

function AdminAccessDenied() {
  return <div className="page-wrap"><div className="page-title"><span className="eyebrow">صلاحيات الحساب</span><h1>لوحة الإدارة</h1><p>هذا الحساب لا يملك صلاحية الوصول إلى لوحة الإدارة.</p></div><div className="admin-panel"><h2>تعذر فتح اللوحة</h2><p>سجّل الدخول بحساب يملك صلاحية الإدارة.</p><p className="admin-help">إذا مُنح حسابك الصلاحية مؤخرًا، سجّل الخروج ثم الدخول من جديد حتى تصل بيانات الصلاحية إلى الجلسة الحالية.</p></div></div>;
}

function Home({ onMembership, onSelectTier }) {
  return <div className="page-wrap">
    <section className="hero"><div><span className="eyebrow light">عضوية الفيصلي الرسمية</span><h1>كن جزءًا من<br /><strong>قصة الفيصلي</strong></h1><p>عضويتك تقرّبك من النادي، تمنحك صوتًا، وتكافئ انتماءك في كل لحظة.</p><button className="primary-button" onClick={onMembership}>اكتشف العضويات <ArrowLeft size={18} /></button></div><div className="hero-crest"><span>AL FAISALY</span><b>FC</b><small>EST. 1954</small></div></section>
    <section className="intro"><div><span className="eyebrow">عن عضوية الفيصلي</span><h2>أكثر من مجرد<br /><span>عضوية.</span></h2></div><p>من أولوية التذاكر إلى الخصومات والتجارب الحصرية، صمّمنا عضويتك لتكون أقرب إلى النادي في كل مباراة وكل انتصار.</p></section>
    <section className="benefits"><article><TicketCheck /><h3>أولوية التذاكر</h3><p>كن أول من يعيش أجواء مباريات الفيصلي.</p></article><article><BadgePercent /><h3>مزايا حصرية</h3><p>خصومات على متجر النادي تصل إلى 20%.</p></article><article><span className="benefit-symbol">✦</span><h3>ولاء العنابي</h3><p>كل 5 مباريات تحضرها تقرّبك من تذاكر مجانية.</p></article></section>
    <section className="tiers"><div className="section-heading"><div><span className="eyebrow">اختر مستوى انتمائك</span><h2>أنواع العضوية</h2></div><span>ثلاث باقات. شغف واحد.</span></div><div className="tier-grid">{tiers.map((tier) => <TierCard tier={tier} key={tier.slug}><button className="outline-button" onClick={() => onSelectTier(tier)}>اختيار الباقة</button></TierCard>)}</div></section>
  </div>;
}

function Membership({ membership, cubs = [], onCubSaved, onSelectTier, isDemo }) {
  const currentTier = membership?.membership_tiers;
  const hasActiveMembership = Boolean(membership);
  const tierName = currentTier?.name ?? (isDemo ? 'العنابي' : null);
  const expiry = formatDate(membership?.ends_at ?? (isDemo ? '2027-05-15' : null));
  const showBanner = hasActiveMembership || isDemo;
  const pendingNames = cubs.filter((cub) => !cub.member_name).length;

  return <div className="page-wrap">
    <div className="page-title"><span className="eyebrow">العضوية</span><h1>عضويتك مع الفيصلي</h1><p>اختر المستوى الذي يناسب شغفك، واستمتع بمزايا أكثر.</p></div>
    {showBanner ? <div className="membership-banner"><span>الباقة الحالية</span><h2>{tierName}</h2><p>تنتهي في {expiry}</p><button className="primary-button" onClick={() => onSelectTier(tiers.find((tier) => tier.name === tierName) ?? tiers[1])}>إدارة العضوية <ArrowLeft size={18} /></button></div>
      : <div className="membership-banner"><span>لا توجد عضوية نشطة</span><h2>{cubs.length ? 'لا توجد عضوية باسمك' : 'لم تشترك بعد في أي باقة'}</h2><p>اختر إحدى الباقات أدناه لتفعيل عضويتك.</p></div>}

    {cubs.length > 0 && <section className="cubs-section">
      <div className="section-heading"><div><span className="eyebrow">عضويات الأطفال</span><h2>أشبال العنابي</h2></div>{pendingNames > 0 && <span className="cubs-pending">{pendingNames === 1 ? 'بطاقة تحتاج اسم الشبل' : `${pendingNames} بطاقات تحتاج اسم الشبل`}</span>}</div>
      <div className="cubs-grid">{cubs.map((cub) => <CubCard cub={cub} key={cub.id} onSaved={onCubSaved} />)}</div>
    </section>}

    <div className="tier-grid">{tiers.map((tier) => <TierCard tier={tier} key={tier.slug}><button className={tier.featured ? 'primary-button' : 'outline-button'} onClick={() => onSelectTier(tier)}>{tier.name === tierName ? 'باقتك الحالية' : tier.slug === 'cub' && cubs.length ? 'إضافة شبل آخر' : 'اختيار الباقة'}</button></TierCard>)}</div>
  </div>;
}

function CubCard({ cub, onSaved }) {
  const [name, setName] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [saving, setSaving] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setStatus({ type: '', message: '' });
    try {
      await saveChildDetails(cub.id, name, birthdate);
      onSaved?.();
    } catch (error) {
      setStatus({ type: 'error', message: error.message });
    } finally {
      setSaving(false);
    }
  };

  if (cub.member_name) {
    return <article className="cub-card">
      <span className="cub-card-label">شبل العنابي</span>
      <h3>{cub.member_name}</h3>
      <p>تاريخ الميلاد: {formatDate(cub.member_birthdate)}</p>
      <p>تنتهي في {formatDate(cub.ends_at)}</p>
    </article>;
  }

  return <form className="cub-card cub-card-form" onSubmit={submit}>
    <span className="cub-card-label">شبل العنابي · بانتظار بيانات الطفل</span>
    <p>أدخل اسم الطفل كما سيظهر على بطاقة العضوية. لا يمكن تغييره لاحقًا إلا عبر النادي.</p>
    <label>اسم الشبل الكامل<input value={name} onChange={(event) => setName(event.target.value)} minLength={3} maxLength={60} required /></label>
    <label>تاريخ الميلاد<input type="date" value={birthdate} max={today} onChange={(event) => setBirthdate(event.target.value)} required /></label>
    <button className="primary-button" type="submit" disabled={saving}>{saving ? 'جارٍ الحفظ...' : 'حفظ بيانات الشبل'}</button>
    {status.message && <p className={`auth-status ${status.type}`}>{status.message}</p>}
    <small>تنتهي في {formatDate(cub.ends_at)}</small>
  </form>;
}

function TierModal({ tier, storeUrl, userEmail, onClose, onContinue, paymentMessage }) {
  return <div className="tier-modal-backdrop" role="presentation" onClick={(event) => event.target === event.currentTarget && onClose()}><section className="tier-modal" role="dialog" aria-modal="true" aria-labelledby="tier-modal-title"><button className="tier-modal-close" onClick={onClose} aria-label="إغلاق">×</button><span className="eyebrow">تأكيد الباقة</span><h2 id="tier-modal-title">{tier.name}</h2><p>{tier.label} · لمدة 12 شهرًا من تاريخ التفعيل</p><div className="tier-modal-details"><div><span>السعر</span><strong>{tier.price} ر.س</strong></div><div><span>خصم المتجر</span><strong>{tier.discount}</strong></div><div><span>المزايا</span><strong>{tier.benefits.length}</strong></div></div><ul className="tier-modal-benefits">{tier.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>{paymentMessage ? <p className="payment-message">{paymentMessage}</p> : <button className="primary-button modal-continue" onClick={onContinue}>{storeUrl ? 'الشراء من المتجر' : 'متابعة'} <ArrowLeft size={18} /></button>}{storeUrl ? <small className="modal-note">{userEmail ? <>استخدم في المتجر نفس البريد <b dir="ltr">{userEmail}</b> ليتم تفعيل العضوية تلقائيًا.</> : 'استخدم في المتجر نفس البريد المسجّل في حسابك ليتم تفعيل العضوية تلقائيًا.'}</small> : <small className="modal-note">الشراء عبر المتجر سيتوفر قريبًا.</small>}</section></div>;
}

function ActivateCard({ onActivated, onGoToMembership }) {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!supabase) {
      setStatus({ type: 'error', message: 'التفعيل غير متاح في النسخة التجريبية.' });
      return;
    }
    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      const result = await redeemActivationCode(code);
      setStatus({ type: 'success', message: result.is_child ? `تم تفعيل عضوية «${result.tier}». أكمل اسم الشبل وتاريخ ميلاده من صفحة «عضويتي» ليظهر على البطاقة.` : `تم تفعيل عضوية «${result.tier}» بنجاح.` });
      setCode('');
      onActivated();
    } catch (error) {
      setStatus({ type: 'error', message: error.message || 'تعذر تفعيل البطاقة.' });
    } finally {
      setLoading(false);
    }
  };

  return <div className="page-wrap"><div className="page-title"><span className="eyebrow">بطاقات العضوية</span><h1>تفعيل بطاقة عضوية</h1><p>اشتريت بطاقة من متجر الفيصلي أو وصلتك هدية؟ أدخل كود التفعيل لإضافة العضوية إلى حسابك.</p></div>
    <form className="activate-card" onSubmit={submit}>
      <label>كود التفعيل<input value={code} onChange={(event) => setCode(event.target.value)} placeholder="FSL-XXXX-XXXX" dir="ltr" autoComplete="off" spellCheck="false" required /></label>
      <button className="primary-button" type="submit" disabled={loading || !code.trim()}>{loading ? 'جارٍ التفعيل...' : 'تفعيل البطاقة'} <ArrowLeft size={18} /></button>
      {status.message && <p className={`auth-status ${status.type}`}>{status.message}</p>}
      {status.type === 'success' && <button type="button" className="outline-button" onClick={onGoToMembership}>عرض عضويتي</button>}
      <small className="activate-note">إذا اشتريت بنفس البريد المسجّل في حسابك، تُفعَّل العضوية تلقائيًا دون الحاجة إلى كود. إذا كانت لديك عضوية سارية، تُضاف المدة الجديدة بعد تاريخ انتهائها.</small>
    </form>
  </div>;
}

function TierCard({ tier, children }) {
  return <article className={tier.featured ? 'tier-card featured' : 'tier-card'}>
    <span className="tier-label">{tier.label}</span>
    <h3>{tier.name}</h3>
    <strong>{tier.price}<small> ر.س</small></strong>
    <ul className="tier-highlights">{tier.highlights.map((item) => <li key={item}>{item}</li>)}</ul>
    <details className="tier-details"><summary>كل المزايا ({tier.benefits.length})</summary><ul>{tier.benefits.map((item) => <li key={item}>{item}</li>)}</ul></details>
    {children}
  </article>;
}

const demoLoyalty = {
  attended: Array.from({ length: 7 }, (_, index) => ({ id: index + 1, opponent: `مباراة تجريبية ${index + 1}`, competition: 'دوري روشن السعودي', match_date: `2026-0${(index % 9) + 1}-15` })),
  rewards: [{ matches_required: 5, free_tickets: 1, status: 'issued' }],
};

function LoyaltyPage({ loyalty, isDemo }) {
  const data = isDemo ? demoLoyalty : loyalty;
  const count = data.attended.length;
  const top = LOYALTY_MILESTONES[LOYALTY_MILESTONES.length - 1].matches;
  const next = LOYALTY_MILESTONES.find((milestone) => milestone.matches > count);
  const rewardFor = (milestone) => data.rewards.find((reward) => reward.matches_required === milestone.matches);

  return <div className="page-wrap loyalty-page">
    <div className="page-title"><span className="eyebrow">برنامج ولاء العنابي · موسم {CURRENT_SEASON}</span><h1>كل مباراة تحضرها تقرّبك من مكافأتك</h1><p>يُحتسب حضورك عند مسح تذكرتك عند بوابات الدخول في مباريات الفيصلي على أرضه.</p></div>

    <section className="loyalty-progress">
      <div className="loyalty-count"><strong>{count}</strong><span>{count === 1 ? 'مباراة حضرتها هذا الموسم' : 'مباريات حضرتها هذا الموسم'}</span></div>
      <div className="loyalty-bar" role="progressbar" aria-valuemin={0} aria-valuemax={top} aria-valuenow={Math.min(count, top)}>
        <span style={{ width: `${Math.min(count / top, 1) * 100}%` }} />
        {LOYALTY_MILESTONES.map((milestone) => <i key={milestone.matches} className={count >= milestone.matches ? 'reached' : ''} style={{ insetInlineStart: `${(milestone.matches / top) * 100}%` }}>{milestone.matches}</i>)}
      </div>
      <p>{next ? <>باقي <b>{matchesLabel(next.matches - count)}</b> لتحصل على <b>{ticketsLabel(next.tickets)}</b>.</> : <b>وصلت إلى أعلى مستوى في البرنامج هذا الموسم!</b>}</p>
    </section>

    <section className="loyalty-milestones">
      {LOYALTY_MILESTONES.map((milestone) => {
        const reward = rewardFor(milestone);
        const state = reward?.status === 'issued' ? 'issued' : reward ? 'earned' : 'locked';
        return <article className={`loyalty-milestone ${state}`} key={milestone.matches}>
          <span>حضور {matchesLabel(milestone.matches)}</span>
          <h3>{ticketsLabel(milestone.tickets)}</h3>
          <small>{state === 'issued' ? 'تم إصدار التذاكر' : state === 'earned' ? 'مستحقة · سيتواصل معك النادي لإصدارها' : `متبقٍ ${matchesLabel(milestone.matches - count)}`}</small>
        </article>;
      })}
    </section>
    <p className="loyalty-note">التذاكر المجانية لمباريات يحددها النادي.</p>

    <section className="loyalty-history">
      <h2>المباريات التي حضرتها</h2>
      {count ? <ul>{data.attended.map((match) => <li key={match.id}><b>الفيصلي × {match.opponent}</b><span>{match.competition}</span><small>{formatDate(match.match_date)}</small></li>)}</ul> : <p className="admin-empty">لم يُسجَّل حضور بعد. احضر مباراة الفيصلي القادمة على أرضه وامسح تذكرتك عند البوابة.</p>}
    </section>
  </div>;
}

const LOYALTY_TARGET = 200;

function LoyaltyAdminPanel() {
  const [stats, setStats] = useState(null);
  const [matches, setMatches] = useState([]);
  const [rewards, setRewards] = useState([]);
  const [newMatch, setNewMatch] = useState({ opponent: '', competition: 'دوري روشن السعودي', matchDate: '' });
  const [importMatch, setImportMatch] = useState('');
  const [contacts, setContacts] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [statsResult, matchesResult, rewardsResult] = await Promise.all([
      supabase.rpc('admin_loyalty_stats', { p_season: CURRENT_SEASON }),
      supabase.from('matches').select('id,opponent,competition,match_date,match_attendance(count)').eq('season', CURRENT_SEASON).order('match_date', { ascending: false }),
      supabase.rpc('admin_loyalty_rewards', { p_season: CURRENT_SEASON }),
    ]);
    const error = statsResult.error || matchesResult.error || rewardsResult.error;
    if (error) {
      setStatus(`تعذر تحميل بيانات الولاء: ${error.message}`);
      return;
    }
    setStats(statsResult.data);
    setMatches(matchesResult.data ?? []);
    setRewards(rewardsResult.data ?? []);
  };

  useEffect(() => { load(); }, []);

  const addMatch = async (event) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.from('matches').insert({ season: CURRENT_SEASON, opponent: newMatch.opponent.trim(), competition: newMatch.competition.trim(), match_date: newMatch.matchDate });
    setBusy(false);
    setStatus(error ? error.message : 'تمت إضافة المباراة.');
    if (!error) {
      setNewMatch({ ...newMatch, opponent: '', matchDate: '' });
      load();
    }
  };

  const importAttendance = async (event) => {
    event.preventDefault();
    const list = contacts.split(/[\s,;]+/).map((item) => item.trim()).filter(Boolean);
    if (!importMatch || !list.length) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('record_match_attendance', { p_match_id: Number(importMatch), p_contacts: list });
    setBusy(false);
    if (error) {
      setStatus(error.message);
      return;
    }
    const missing = data.not_found ?? [];
    setStatus(`سُجّل ${data.recorded} حضور جديد · ${data.duplicates} مسجّل سابقًا${missing.length ? ` · غير موجود في الحسابات المؤكدة (${missing.length}): ${missing.join('، ')}` : ''}`);
    setContacts('');
    load();
  };

  const markIssued = async (id) => {
    const { error } = await supabase.from('loyalty_rewards').update({ status: 'issued', issued_at: new Date().toISOString() }).eq('id', id);
    setStatus(error ? error.message : 'تم تحديث حالة المكافأة.');
    if (!error) load();
  };

  const registered = stats?.registered_users ?? 0;

  return <div className="admin-panel loyalty-admin">
    <h2>برنامج ولاء العنابي · موسم {CURRENT_SEASON}</h2>
    <div className="admin-metrics">
      <div className="admin-metric"><small>المسجلون (المستهدف {LOYALTY_TARGET})</small><strong>{registered}</strong><div className="loyalty-target"><span style={{ width: `${Math.min(registered / LOYALTY_TARGET, 1) * 100}%` }} /></div></div>
      <div className="admin-metric"><small>أعضاء حضروا مباريات</small><strong>{stats?.attending_users ?? 0}</strong></div>
      <div className="admin-metric"><small>إجمالي الحضور</small><strong>{stats?.total_attendance ?? 0}</strong></div>
      <div className="admin-metric"><small>مكافآت بانتظار الإصدار</small><strong>{stats?.pending_rewards ?? 0}</strong></div>
    </div>
    {status && <p className="admin-status">{status}</p>}

    <div className="loyalty-admin-forms">
      <form className="admin-voucher-form" onSubmit={addMatch}>
        <h3>إضافة مباراة على أرض الفيصلي</h3>
        <label>الفريق المنافس<input value={newMatch.opponent} onChange={(event) => setNewMatch({ ...newMatch, opponent: event.target.value })} required /></label>
        <label>البطولة<input value={newMatch.competition} onChange={(event) => setNewMatch({ ...newMatch, competition: event.target.value })} required /></label>
        <label>تاريخ المباراة<input type="date" value={newMatch.matchDate} onChange={(event) => setNewMatch({ ...newMatch, matchDate: event.target.value })} required /></label>
        <button className="primary-button" type="submit" disabled={busy}>إضافة المباراة</button>
      </form>

      <form className="admin-voucher-form" onSubmit={importAttendance}>
        <h3>تسجيل الحضور من مسح البوابات</h3>
        <label>المباراة<select value={importMatch} onChange={(event) => setImportMatch(event.target.value)} required><option value="">اختر المباراة</option>{matches.map((match) => <option value={match.id} key={match.id}>الفيصلي × {match.opponent} · {formatDate(match.match_date)}</option>)}</select></label>
        <label>البريد الإلكتروني للحاضرين (واحد في كل سطر)<textarea rows={6} value={contacts} onChange={(event) => setContacts(event.target.value)} dir="ltr" placeholder={'fan1@example.com\nfan2@example.com'} required /></label>
        <button className="primary-button" type="submit" disabled={busy || !importMatch}>تسجيل الحضور</button>
        <small className="admin-help">تُمنح المكافآت تلقائيًا عند وصول العضو إلى 5 و10 و15 مباراة.</small>
      </form>
    </div>

    <h3>المكافآت المستحقة</h3>
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>العضو</th><th>المستوى</th><th>المكافأة</th><th>الحالة</th><th></th></tr></thead><tbody>
      {rewards.map((reward) => <tr key={reward.id}><td><div>{reward.full_name || '—'}</div><small dir="ltr">{reward.email}</small></td><td>{matchesLabel(reward.matches_required)}</td><td>{ticketsLabel(reward.free_tickets)}</td><td><span className="admin-chip">{reward.status === 'issued' ? 'تم الإصدار' : 'بانتظار الإصدار'}</span></td><td>{reward.status === 'pending' && <button className="outline-button" onClick={() => markIssued(reward.id)}>تم إصدار التذاكر</button>}</td></tr>)}
    </tbody></table>{!rewards.length && <p className="admin-empty">لا توجد مكافآت مستحقة بعد.</p>}</div>

    <h3>مباريات الموسم</h3>
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>المباراة</th><th>البطولة</th><th>التاريخ</th><th>الحضور المسجّل</th></tr></thead><tbody>
      {matches.map((match) => <tr key={match.id}><td>الفيصلي × {match.opponent}</td><td>{match.competition}</td><td>{formatDate(match.match_date)}</td><td>{match.match_attendance?.[0]?.count ?? 0}</td></tr>)}
    </tbody></table>{!matches.length && <p className="admin-empty">أضف مباريات الفيصلي على أرضه لبدء تسجيل الحضور.</p>}</div>
  </div>;
}

function Wallet({ vouchers, isDemo }) {
  const demoVouchers = [
    { title: 'قسيمة الترحيب', value: 200, expires_at: '2027-05-15' },
    { title: 'مكافأة الولاء', value: 30, expires_at: '2026-12-31' },
  ];
  const displayedVouchers = isDemo && !vouchers.length ? demoVouchers : vouchers;
  const balance = displayedVouchers.reduce((total, voucher) => total + Number(voucher.value || 0), 0);

  return <div className="page-wrap"><div className="page-title"><span className="eyebrow">المحفظة</span><h1>قسائمك ومكافآتك</h1><p>قسائم المتجر المضافة إلى حسابك.</p></div><div className="wallet-balance"><span>إجمالي الرصيد المتاح</span><strong>{balance} <small>ر.س</small></strong><p>قسائمك محمية ومخصصة لحسابك</p></div>{displayedVouchers.length ? displayedVouchers.map((voucher) => <div className="voucher" key={voucher.code ?? voucher.title}><WalletCards /><div><strong>{voucher.title}</strong><small>صالحة حتى {formatDate(voucher.expires_at)}</small></div><b>{voucher.value} ر.س</b></div>) : <p className="admin-empty">لا توجد قسائم متاحة حاليًا.</p>}</div>;
}

export default App;
