import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  Activity, ArrowLeft, ArrowRight, ArrowUpRight,
  BarChart3, CalendarDays, Check, CheckCircle2, ChevronDown, CircleAlert, Copy, Cpu, Database, Download,
  Eye, EyeOff, FileLock2, FileText, Fingerprint, Globe2, LayoutDashboard, Link2,
  LockKeyhole, Menu, MessageSquareText, Network, PanelLeftClose, Radar,
  History, RefreshCw, ScanLine, ScanSearch, Search, Server, Shield, ShieldAlert, ShieldCheck, X,
} from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const http = axios.create({ baseURL: API, timeout: 30000, headers: { 'Content-Type': 'application/json' } });
const ROUTES = [
  { id: 'overview', label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { id: 'url', label: 'URL scanner', path: '/dashboard/url-scanner', icon: Link2 },
  { id: 'message', label: 'Message scanner', path: '/dashboard/message-scanner', icon: MessageSquareText },
  { id: 'vault', label: 'Secure vault', path: '/dashboard/vault', icon: LockKeyhole },
  { id: 'integrity', label: 'Integrity verification', path: '/dashboard/integrity', icon: Fingerprint },
  { id: 'history', label: 'Scan history', path: '/dashboard/history', icon: History },
  { id: 'analytics', label: 'Analytics', path: '/dashboard/analytics', icon: BarChart3 },
];

async function request(path, body) {
  try {
    const response = await http.post(path, body);
    return response.data;
  } catch (error) {
    if (error.response) throw new Error(error.response.data?.error || 'The request could not be completed.');
    if (error.code === 'ECONNABORTED') throw new Error('CipherMind API request timed out. Please try again.');
    throw new Error('CipherMind API is offline. Start the Flask backend and try again.');
  }
}

function routeFromPath(path) {
  if (path === '/' || path === '') return 'home';
  if (path.startsWith('/dashboard/url-scanner')) return 'url';
  if (path.startsWith('/dashboard/message-scanner')) return 'message';
  if (path.startsWith('/dashboard/integrity')) return 'integrity';
  if (path.startsWith('/dashboard/vault')) return 'vault';
  if (path.startsWith('/dashboard/history')) return 'history';
  if (path.startsWith('/dashboard/analytics')) return 'analytics';
  return 'overview';
}

function useNavigation() {
  const [route, setRoute] = useState(() => routeFromPath(window.location.pathname));
  const [vaultTab, setVaultTab] = useState(() => new URLSearchParams(window.location.search).get('tab') || 'text');
  useEffect(() => {
    const onPop = () => {
      setRoute(routeFromPath(window.location.pathname));
      setVaultTab(new URLSearchParams(window.location.search).get('tab') || 'text');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = useCallback((to, tab) => {
    const url = tab ? `${to}?tab=${tab}` : to;
    window.history.pushState({}, '', url);
    setRoute(routeFromPath(to));
    if (tab) setVaultTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  return { route, navigate, vaultTab, setVaultTab };
}

function useReveal(route) {
  useEffect(() => {
    if (route !== 'home') return undefined;
    const targets = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14 });
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [route]);
}

export default function App() {
  const { route, navigate, vaultTab, setVaultTab } = useNavigation();
  useReveal(route);
  useEffect(() => {
    document.title = route === 'home' ? 'CipherMind — Security starts with awareness' : 'CipherMind — Security command';
  }, [route]);
  return route === 'home'
    ? <Landing navigate={navigate} />
    : <Dashboard route={route} navigate={navigate} vaultTab={vaultTab} setVaultTab={setVaultTab} />;
}

function Brand({ compact = false }) {
  return <span className={`brand-lockup${compact ? ' brand-compact' : ''}`}>
    <span className="brand-mark"><Shield size={21} strokeWidth={1.8} /><span className="brand-mark-core" /></span>
    <span className="brand-copy"><strong>CipherMind</strong><small>SECURITY INTELLIGENCE</small></span>
  </span>;
}

function Landing({ navigate }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 22);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const go = (path, tab) => { setMenuOpen(false); navigate(path, tab); };
  return <div className="site-shell">
    <header className={`site-nav${scrolled ? ' nav-scrolled' : ''}`}>
      <div className="nav-inner"><a className="brand-link" href="/" onClick={(e) => { e.preventDefault(); go('/'); }}><Brand /></a>
        <nav className={`public-links${menuOpen ? ' mobile-open' : ''}`} aria-label="Main navigation">
          <a href="#home" onClick={() => setMenuOpen(false)}>Home</a><a href="#features" onClick={() => setMenuOpen(false)}>Features</a><a href="#technology" onClick={() => setMenuOpen(false)}>Technology</a><a href="#about" onClick={() => setMenuOpen(false)}>About</a>
          <button className="mobile-launch" onClick={() => go('/dashboard')}>Launch dashboard <ArrowUpRight size={16} /></button>
        </nav>
        <div className="nav-actions"><a className="nav-explore" href="#features">Explore platform</a><button className="nav-launch" onClick={() => go('/dashboard')}>Launch dashboard <ArrowUpRight size={15} /></button></div>
        <button className="menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
      </div>
    </header>
    <main>
      <section className="hero-section" id="home">
        <div className="hero-grid-bg" /><div className="hero-glow hero-glow-a" /><div className="hero-glow hero-glow-b" />
        <div className="hero-network-backdrop" aria-hidden="true"><span /><span /><span /><span /><span /><span /></div>
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="eyebrow-pill"><span className="eyebrow-dot" /> SECURITY, WITH CLARITY</div>
            <h1>Your digital world.<br /><span>Secured by intelligence.</span></h1>
            <p className="hero-description">Stay ahead of evolving digital threats with intelligent phishing detection, secure encryption, and advanced data integrity verification.</p>
            <div className="hero-ctas"><button className="button button-primary" onClick={() => document.querySelector('#features')?.scrollIntoView({ behavior: 'smooth' })}>Explore security tools <ArrowRight size={16} /></button><button className="button button-quiet" onClick={() => navigate('/dashboard')}>Launch dashboard <ArrowUpRight size={16} /></button></div>
            <div className="hero-assurance"><span><CheckCircle2 size={15} /> Local-first analysis</span><i /><span><CheckCircle2 size={15} /> Your content stays yours</span></div>
          </div>
          <SecurityVisual />
        </div>
        <div className="hero-bottomline"><span>INTELLIGENCE FOR A MORE SECURE INTERNET</span><span className="scroll-cue">SCROLL TO EXPLORE <ChevronDown size={14} /></span></div>
      </section>

      <LandingUrlScanner />

      <section className="trust-strip" aria-label="Security capabilities"><div><span className="trust-icon"><Radar size={18} /></span><span>Threat-aware decisions</span></div><div><span className="trust-icon"><LockKeyhole size={18} /></span><span>Authenticated encryption</span></div><div><span className="trust-icon"><Fingerprint size={18} /></span><span>Integrity you can verify</span></div><div className="trust-caption">BUILT FOR THE MOMENTS THAT MATTER</div></section>

      <section className="features-section section-pad" id="features">
        <div className="section-head" data-reveal><div><div className="section-kicker">A focused security toolkit</div><h2>Four ways to stay<br /><span>one step ahead.</span></h2></div><p>Practical security tools that help you inspect, understand, and protect the information moving through your digital life.</p></div>
        <div className="feature-grid">
          <svg className="feature-connections" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M48 24 C49 24 51 24 52 24 M48 76 C49 76 51 76 52 76 M25 48 C25 49 25 51 25 52 M75 48 C75 49 75 51 75 52" /></svg>
          <FeatureCard num="01" icon={Globe2} title="Phishing URL scanner" desc="Analyze suspicious URLs with a machine learning model and inspect the signals behind each risk estimate." visual={<UrlVisual />} action={() => navigate('/dashboard/url-scanner')} />
          <FeatureCard num="02" icon={MessageSquareText} title="Message threat analysis" desc="Review message wording for phishing attempts, social engineering, and common spam patterns." visual={<MessageVisual />} action={() => navigate('/dashboard/message-scanner')} />
          <FeatureCard num="03" icon={LockKeyhole} title="Secure vault" desc="Protect sensitive text and files with AES-256-GCM authenticated encryption." visual={<VaultVisual />} action={() => navigate('/dashboard/vault', 'text')} />
          <FeatureCard num="04" icon={Fingerprint} title="Integrity verification" desc="Create and verify HMAC-SHA256 tags to detect changes and verify data authenticity." visual={<IntegrityVisual />} action={() => navigate('/dashboard/vault', 'integrity')} />
        </div>
      </section>

      <section className="process-section section-pad" id="about">
        <div className="process-top" data-reveal><div><div className="section-kicker">From signal to confidence</div><h2>A clearer path to<br /><span>digital protection.</span></h2></div><p>Each tool is designed to make a complex security task understandable and actionable.</p></div>
        <div className="process-steps"><ProcessStep num="01" title="Submit" text="Bring a URL, message, or file into the tool you need." icon={ScanLine} /><div className="step-connector"><span /></div><ProcessStep num="02" title="Analyze" text="CipherMind applies local machine learning or cryptographic checks." icon={Cpu} /><div className="step-connector"><span /></div><ProcessStep num="03" title="Protect" text="Review the result, verify integrity, or securely encrypt your data." icon={ShieldCheck} /></div>
      </section>

      <section className="technology-section section-pad" id="technology">
        <div className="tech-copy" data-reveal><div className="section-kicker">A transparent foundation</div><h2>Purpose-built tools.<br /><span>Proven technology.</span></h2><p>Built with established libraries and cryptographic standards. Model estimates are clearly labeled and stay on your local platform.</p><button className="text-link" onClick={() => navigate('/dashboard')}>Explore the platform <ArrowRight size={16} /></button></div>
        <div className="tech-panel" data-reveal><div className="tech-panel-head"><span>THE CIPHERMIND STACK</span><span className="tech-live"><i /> LOCAL PLATFORM</span></div><div className="tech-grid"><Tech icon={CodeMark} name="React" type="Frontend" /><Tech icon={FileText} name="JavaScript" type="Language" /><Tech icon={Server} name="Python · Flask" type="API" /><Tech icon={Database} name="MongoDB" type="Optional storage" /><Tech icon={Cpu} name="Scikit-learn" type="Machine learning" /><Tech icon={LockKeyhole} name="AES-256-GCM" type="Encryption" /><Tech icon={Fingerprint} name="HMAC-SHA256" type="Integrity" /><Tech icon={Network} name="REST API" type="Integration" /></div><div className="tech-panel-foot"><span>Designed for local demonstration</span><ArrowUpRight size={15} /></div></div>
      </section>

      <section className="final-cta section-pad"><div className="cta-pattern" /><div className="cta-content" data-reveal><div className="section-kicker">Awareness is your first line of defense</div><h2>Security starts<br /><span>with awareness.</span></h2><p>Explore your security tools and take a smarter approach to digital protection.</p><button className="button button-primary" onClick={() => navigate('/dashboard')}>Launch CipherMind dashboard <ArrowRight size={16} /></button></div><div className="cta-orbit"><div className="cta-orbit-ring ring-one" /><div className="cta-orbit-ring ring-two" /><ShieldCheck size={68} strokeWidth={1.15} /></div></section>
    </main>
    <footer className="site-footer"><div className="footer-main"><div className="footer-brand"><Brand /><p>AI-powered security intelligence for a more considered digital world.</p><span className="academic-note">ACADEMIC SECURITY PROJECT</span></div><div className="footer-column"><b>Explore</b><a href="#home">Home</a><a href="#features">Features</a><a href="#technology">Technology</a></div><div className="footer-column"><b>Security tools</b><button onClick={() => navigate('/dashboard/url-scanner')}>URL scanner</button><button onClick={() => navigate('/dashboard/message-scanner')}>Message scanner</button><button onClick={() => navigate('/dashboard/vault')}>Secure vault</button></div><div className="footer-column"><b>Platform</b><button onClick={() => navigate('/dashboard')}>Dashboard</button><span>Built with React + Flask</span><span>Local-first processing</span></div></div><div className="footer-bottom"><span>© 2026 CipherMind · B.Tech CSE Project</span><span>SECURITY INTELLIGENCE PLATFORM</span></div></footer>
  </div>;
}

function SecurityVisual() {
  const sceneRef = useRef(null);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return undefined;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotionPreference = () => setReducedMotion(motionQuery.matches);
    const moveScene = (event) => {
      if (motionQuery.matches || event.pointerType === 'touch') return;
      const bounds = scene.getBoundingClientRect();
      const dx = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
      const dy = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
      scene.style.setProperty('--pointer-x', `${dx * 9}px`);
      scene.style.setProperty('--pointer-y', `${dy * 7}px`);
      scene.style.setProperty('--shield-pointer-x', `${dx * 4}px`);
      scene.style.setProperty('--shield-pointer-y', `${dy * 3}px`);
    };
    const resetPointer = () => {
      scene.style.setProperty('--pointer-x', '0px'); scene.style.setProperty('--pointer-y', '0px');
      scene.style.setProperty('--shield-pointer-x', '0px'); scene.style.setProperty('--shield-pointer-y', '0px');
    };
    let frame = 0;
    const updateScrollParallax = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => scene.style.setProperty('--scroll-shift', `${Math.min(window.scrollY * 0.1, 42)}px`));
    };
    syncMotionPreference();
    scene.addEventListener('pointermove', moveScene, { passive: true });
    scene.addEventListener('pointerleave', resetPointer);
    window.addEventListener('scroll', updateScrollParallax, { passive: true });
    motionQuery.addEventListener?.('change', syncMotionPreference);
    return () => {
      cancelAnimationFrame(frame);
      scene.removeEventListener('pointermove', moveScene);
      scene.removeEventListener('pointerleave', resetPointer);
      window.removeEventListener('scroll', updateScrollParallax);
      motionQuery.removeEventListener?.('change', syncMotionPreference);
    };
  }, []);
  return <div ref={sceneRef} className="security-visual" aria-label="Animated cybersecurity network, radar and shield visualization">
    <div className="scene-kicker"><span className="visual-label-dot" /> THREAT NETWORK <span>ANIMATED MODEL</span></div>
    <div className="scene-network-layer" aria-hidden="true">
      <svg className="threat-network" viewBox="0 0 640 520" role="presentation">
        <g className="network-links">
          <path d="M72 126 182 88 278 150 406 87 555 139 592 268 488 372 354 426 231 353 88 392 48 265 182 88 231 353 278 150 354 426 406 87 488 372" />
          <path className="network-link-active" d="M72 126 182 88 278 150 406 87 555 139 592 268 488 372 354 426 231 353 88 392 48 265 72 126" />
        </g>
        {[[72,126,'a'],[182,88,'b'],[278,150,'c'],[406,87,'d'],[555,139,'e'],[592,268,'f'],[488,372,'g'],[354,426,'h'],[231,353,'i'],[88,392,'j'],[48,265,'k']].map(([cx,cy,id]) => <g key={id} className={`network-node node-${id}`}><circle className="node-pulse" cx={cx} cy={cy} r="9"/><circle className="node-core" cx={cx} cy={cy} r="3.4"/></g>)}
        {!reducedMotion && <>
          <circle className="network-packet packet-one" r="3"><animateMotion dur="5.5s" repeatCount="indefinite" path="M72 126 182 88 278 150 406 87 555 139" /></circle>
          <circle className="network-packet packet-two" r="2.5"><animateMotion dur="7s" begin="-2.8s" repeatCount="indefinite" path="M592 268 488 372 354 426 231 353 88 392" /></circle>
          <circle className="network-packet packet-three" r="2"><animateMotion dur="6.2s" begin="-1.4s" repeatCount="indefinite" path="M48 265 72 126 182 88 278 150" /></circle>
        </>}
      </svg>
      <div className="network-readout readout-left"><span>NODE / 07</span><b>Encrypted route</b><i /></div>
      <div className="network-readout readout-bottom"><span>FLOW / 02</span><b>Signal path active</b><i /></div>
    </div>
    <div className="shield-assembly">
      <div className="shield-ring shield-ring-outer" /><div className="shield-ring shield-ring-middle" /><div className="shield-ring shield-ring-inner" />
      <i className="shield-particle particle-a" /><i className="shield-particle particle-b" /><i className="shield-particle particle-c" /><i className="shield-particle particle-d" /><i className="shield-particle particle-e" />
      <svg className="hero-shield-mark" viewBox="0 0 180 206" role="img" aria-label="Emerald CipherMind shield"><path className="shield-outline" d="M90 8 157 34v54c0 48-27 83-67 109C50 171 23 136 23 88V34L90 8Z"/><path className="shield-inner" d="M90 23 143 43v45c0 38-20 67-53 88-33-21-53-50-53-88V43l53-20Z"/><path className="shield-check" d="m63 101 18 18 38-40"/></svg>
      <span className="shield-wordmark">CIPHER<span>MIND</span></span>
    </div>
    <div className="radar-console" aria-label="Animated radar visualization">
      <div className="radar-console-head"><span><i /> RADAR / 01</span><b>SCAN SIMULATION</b></div>
      <div className="radar-display"><i className="radar-ring radar-ring-a"/><i className="radar-ring radar-ring-b"/><i className="radar-ring radar-ring-c"/><i className="radar-axis radar-axis-x"/><i className="radar-axis radar-axis-y"/><i className="radar-sweep"/><i className="radar-contact contact-a"/><i className="radar-contact contact-b"/><i className="radar-contact contact-c"/><span className="radar-origin"/></div>
      <div className="radar-console-foot"><span>SWEEP CYCLE</span><b>LOCAL VISUALIZATION</b></div>
    </div>
    <div className="scene-caption"><span>NETWORK ACTIVITY</span><i/><span>VISUALIZATION ONLY</span></div>
  </div>;
}

function LandingUrlScanner() {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const scan = async (event) => {
    event.preventDefault();
    if (busy || !url.trim()) return;
    setBusy(true); setError(''); setResult(null);
    try { setResult(await request('/scan/url', { url: url.trim() })); }
    catch (requestError) { setError(requestError.message || 'The URL scan could not be completed.'); }
    finally { setBusy(false); }
  };
  return <section className="landing-scan-section" id="url-check">
    <div className="landing-scan-inner">
      <div className="landing-scan-copy" data-reveal><div className="section-kicker"><span className="eyebrow-dot"/> URL THREAT CHECK</div><h2>One link.<br/><span>A clearer signal.</span></h2><p>Run the same URL model used in the CipherMind dashboard. The result comes from your connected local API.</p><div className="scan-assurance"><ShieldCheck size={16}/> Model output and confidence, straight from the API</div></div>
      <div className={`landing-scanner-card${busy ? ' is-scanning' : ''}`} data-reveal aria-busy={busy}>
        <div className="landing-scanner-head"><div><span className="scanner-icon"><ScanSearch size={17}/></span><span><b>URL inspection</b><small>STRUCTURAL SIGNAL ANALYSIS</small></span></div><span className={`scanner-connection${busy ? ' working' : ''}`}><i/>{busy ? 'REQUEST IN PROGRESS' : 'READY'}</span></div>
        <form className="landing-scanner-form" onSubmit={scan}><label htmlFor="landing-url-input">Website URL</label><div className="landing-input-row"><div className="landing-url-field"><Globe2 size={16}/><input id="landing-url-input" type="text" inputMode="url" autoComplete="url" maxLength={2048} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://example.com" disabled={busy}/><button type="button" aria-label="Clear URL" onClick={()=>{setUrl('');setResult(null);setError('')}} disabled={busy||!url}><X size={15}/></button></div><button className="button button-primary landing-scan-button" type="submit" disabled={busy||!url.trim()}>{busy?<RefreshCw size={16} className="spin"/>:<ScanSearch size={16}/>} {busy?'Analyzing':'Analyze URL'}</button></div></form>
        {busy&&<div className="request-progress" role="progressbar" aria-label="Waiting for URL model response"><span/></div>}
        {error&&<div className="landing-scan-error" role="alert"><CircleAlert size={16}/>{error}</div>}
        {result?<ResultPanel result={result}/>:<div className="landing-scan-idle"><span className="idle-signal"><i/></span><span>{busy?'Waiting for the URL model response…':'Paste a URL to inspect model signals and calibrated risk.'}</span></div>}
      </div>
    </div>
  </section>;
}

function FeatureCard({ num, icon: Icon, title, desc, visual, action }) {
  return <article className="feature-card" data-reveal style={{'--reveal-delay':`${(Number(num)-1)*85}ms`}}><div className="feature-visual">{visual}<span className="feature-index">{num} / TOOL</span></div><div className="feature-card-body"><div className="feature-heading"><span className="feature-icon"><Icon size={18} /></span><span className="feature-arrow"><ArrowUpRight size={17} /></span></div><h3>{title}</h3><p>{desc}</p><div className="feature-actions"><button onClick={action}>Learn more <ArrowRight size={14} /></button><button className="open-tool" onClick={action}>Open tool <ArrowUpRight size={14} /></button></div></div></article>;
}

function UrlVisual() { return <div className="mini-window url-demo"><div className="mini-window-top"><span /><span /><span /><small>URL INSPECTION</small></div><div className="fake-url"><Globe2 size={13} /><span>https://account-check.example</span><ScanLine size={14} /></div><div className="url-scan-line" /><div className="feature-mini-result"><span className="mini-risk"><i /></span><span><b>Risk indicators</b><small>Hostname · URL length · HTTPS</small></span><span className="mini-value">ML</span></div></div>; }
function MessageVisual() { return <div className="mini-window message-demo"><div className="message-demo-head"><MessageSquareText size={15} /><span>MESSAGE REVIEW</span><i /></div><div className="message-line">Your account requires immediate</div><div className="message-line"><mark>verification</mark>. <mark>Click here</mark> to</div><div className="message-line">avoid <mark>suspension</mark>.</div><div className="message-class"><span><ShieldAlert size={14} /> Indicators found</span><b>REVIEW</b></div></div>; }
function VaultVisual() { return <div className="vault-demo"><div className="vault-ring vr-one" /><div className="vault-ring vr-two" /><div className="vault-lock"><LockKeyhole size={28} /><span /></div><div className="vault-file vf-one"><FileText size={15} /><i /><i /><i /></div><div className="vault-file vf-two"><FileLock2 size={15} /><i /><i /></div><div className="vault-encrypted">7f 2a c1 9d 04 e8</div></div>; }
function IntegrityVisual() { return <div className="integrity-demo"><div className="integrity-scan"><div className="hash-lines"><i /><i /><i /><i /><i /></div><div className="integrity-seal"><Fingerprint size={30} /><Check size={13} /></div><div className="hash-lines hash-right"><i /><i /><i /><i /><i /></div></div><div className="integrity-readout"><span><i /> HMAC-SHA256</span><b>AUTHENTICATED</b></div><div className="integrity-code">8f2c&nbsp; 91ae&nbsp; c74d&nbsp; 3b10</div></div>; }
function ProcessStep({ num, title, text, icon: Icon }) { return <article className="process-step" data-reveal><span className="step-num">{num}</span><div className="step-icon"><Icon size={21} /></div><h3>{title}</h3><p>{text}</p></article>; }
function Tech({ icon: Icon, name, type }) { return <div className="tech-item"><span><Icon size={17} /></span><div><b>{name}</b><small>{type}</small></div></div>; }
function CodeMark({ size = 17 }) { return <span className="code-mark" style={{ width: size, height: size }}>R</span>; }

function Dashboard({ route, navigate, vaultTab, setVaultTab }) {
  const [health, setHealth] = useState(null);
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);
  const [secret, setSecret] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [envelope, setEnvelope] = useState(null);
  const [plain, setPlain] = useState('');
  const [file, setFile] = useState(null);
  const [fileEnvelope, setFileEnvelope] = useState(null);
  const [filePass, setFilePass] = useState('');
  const [integrityText, setIntegrityText] = useState('');
  const [integrityKey, setIntegrityKey] = useState('');
  const [integrityTag, setIntegrityTag] = useState('');
  const [integrityResult, setIntegrityResult] = useState(null);
  const [integrityFile, setIntegrityFile] = useState(null);
  const [integrityFileTag, setIntegrityFileTag] = useState('');
  const fileInput = useRef(null);
  const active = route === 'home' ? 'overview' : route;
  const pageTitle = active === 'overview' ? 'Overview' : active === 'url' ? 'URL scanner' : active === 'message' ? 'Message scanner' : active === 'history' ? 'Scan history' : active === 'analytics' ? 'Analytics' : active === 'integrity' ? 'Integrity verification' : 'Secure vault';

  const refresh = useCallback(async () => {
    try {
      const [healthResponse, statsResponse, activityResponse] = await Promise.all([http.get('/health'), http.get('/dashboard/stats'), http.get('/activity')]);
      const h = healthResponse.data; const s = statsResponse.data;
      setHealth(h); setStats(s); setActivity(activityResponse.data.items || []);
    } catch { setHealth({ status: 'offline', mongodb: false, storage: 'unavailable' }); }
  }, []);
  useEffect(() => {
    refresh(); const interval = window.setInterval(refresh, 15000);
    return () => window.clearInterval(interval);
  }, [refresh]);
  useEffect(() => { setError(''); setResult(null); setMobileNav(false); }, [route]);
  const run = async (operation) => {
    if (busy) return;
    setBusy(true); setError(''); setResult(null);
    try { await operation(); } catch (e) { setError(e.message || 'The request could not be completed.'); }
    finally { setBusy(false); }
  };
  const scanUrl = () => run(async () => { const data = await request('/scan/url', { url }); setResult({ ...data, type: 'url' }); await refresh(); });
  const scanMessage = () => run(async () => { const data = await request('/scan/message', { message }); setResult({ ...data, type: 'message' }); await refresh(); });
  const encryptText = () => run(async () => { const data = await request('/crypto/encrypt', { message: secret, passphrase: pass }); setEnvelope(data.envelope); setPlain(''); await refresh(); });
  const decryptText = () => run(async () => { const data = await request('/crypto/decrypt', { envelope, passphrase: pass }); setPlain(data.plaintext); });
  const encryptFile = () => run(async () => {
    if (!file || file.size > 6 * 1024 * 1024) throw new Error('Choose a file smaller than 6 MB.');
    const data = await request('/crypto/encrypt-file', { name: file.name, data: toBase64(await file.arrayBuffer()), passphrase: filePass });
    setFileEnvelope(data.file); await refresh();
  });
  const decryptFile = () => run(async () => {
    const data = await request('/crypto/decrypt-file', { file: fileEnvelope, passphrase: filePass });
    download(Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0)), data.name, 'application/octet-stream');
  });
  const generateTextHmac = () => run(async () => { const data = await request('/integrity/generate', { content: integrityText, key: integrityKey }); setIntegrityTag(data.hmac); setIntegrityResult(null); await refresh(); });
  const verifyTextHmac = () => run(async () => { setIntegrityResult(await request('/integrity/verify', { content: integrityText, key: integrityKey, hmac: integrityTag })); await refresh(); });
  const generateFileHmac = () => run(async () => { if (!integrityFile) throw new Error('Choose a file first.'); const data = await request('/integrity/generate-file', { data: toBase64(await integrityFile.arrayBuffer()), key: integrityKey }); setIntegrityFileTag(data.hmac); setIntegrityResult(null); await refresh(); });
  const verifyFileHmac = () => run(async () => { setIntegrityResult(await request('/integrity/verify-file', { data: toBase64(await integrityFile.arrayBuffer()), key: integrityKey, hmac: integrityFileTag })); await refresh(); });

  const go = (path, tab) => { navigate(path, tab); setMobileNav(false); };
  return <div className={`dashboard-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
    {mobileNav && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <aside className={`dashboard-sidebar${mobileNav ? ' drawer-open' : ''}`}>
      <button className="dash-brand" onClick={() => go('/')} aria-label="Back to CipherMind home"><Brand /></button>
      <div className="dash-workspace"><span className="workspace-avatar">CM</span><span className="workspace-copy"><b>Personal workspace</b><small>Local environment</small></span><ChevronDown size={14} /></div>
      <div className="sidebar-label">WORKSPACE</div><nav className="dash-nav" aria-label="Dashboard navigation">
        {ROUTES.map(({ id, label, path, icon: Icon }) => <button key={id} className={`dash-nav-item${active === id ? ' active' : ''}`} title={collapsed ? label : undefined} onClick={() => go(path)}><Icon size={18} /><span>{label}</span>{active === id && <i />}</button>)}
      </nav>
      <div className="sidebar-bottom"><div className="side-status"><span className={`status-led ${health?.status === 'ok' ? 'online' : ''}`} /><span className="side-status-copy"><b>{health?.status === 'ok' ? 'API connected' : 'API offline'}</b><small>{health?.storage || 'Checking connection'}</small></span></div><button className="sidebar-home" onClick={() => go('/')}><ArrowLeft size={15} /><span>Back to homepage</span></button><small className="side-version">CIPHERMIND · LOCAL SECURITY</small></div>
      <button className="collapse-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}><PanelLeftClose size={16} /></button>
    </aside>
    <main className="dashboard-main">
      <header className="dashboard-topbar"><button className="dash-mobile-menu" aria-label="Open navigation" onClick={() => setMobileNav(true)}><Menu size={19} /></button><div className="breadcrumb"><span>SECURITY CONSOLE</span><b>/</b><strong>{pageTitle.toUpperCase()}</strong></div><div className="topbar-right"><div className={`api-pill${health?.status === 'ok' ? ' connected' : ' disconnected'}`}><i />{health?.status === 'ok' ? 'API connected' : 'API offline'}</div><span className="topbar-divider" /><span className="user-chip"><span>CM</span> Security analyst</span></div></header>
      <div className="dash-content">
        {active === 'overview' && <Overview stats={stats} health={health} navigate={go} url={url} setUrl={setUrl} busy={busy} scanUrl={scanUrl} result={result?.type === 'url' ? result : null} error={error} />}
        {active === 'url' && <ToolPage icon={Link2} eyebrow="THREAT INTELLIGENCE / URL" title="Inspect a link before you trust it." desc="The local model evaluates URL structure and highlights signals that may indicate phishing." error={error}>
          <div className="input-label-row"><label htmlFor="url-input">Website URL</label><span>HTTP or HTTPS URL</span></div><div className="url-input-wrap"><Globe2 size={18} /><input id="url-input" value={url} maxLength={2048} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !busy && url.trim() && scanUrl()} placeholder="https://example.com" autoComplete="url" /><button aria-label="Clear URL" onClick={() => { setUrl(''); setResult(null); }} disabled={!url}><X size={16} /></button></div><p className="form-hint">URL is analyzed locally. Results are estimates, not a guarantee that a website is safe.</p><button className="button button-primary action-button" onClick={scanUrl} disabled={busy || !url.trim()}>{busy ? <RefreshCw className="spin" size={17} /> : <ScanSearch size={17} />}{busy ? 'Analyzing URL…' : 'Analyze URL'}<ArrowRight size={15} /></button>
          {result?.type === 'url' && <ResultPanel result={result} />}
        </ToolPage>}
        {active === 'message' && <ToolPage icon={MessageSquareText} eyebrow="THREAT INTELLIGENCE / MESSAGE" title="Read between the lines." desc="Check a suspicious email or message for common phishing and social engineering patterns." error={error}>
          <div className="input-label-row"><label htmlFor="message-input">Message content</label><span>{message.length.toLocaleString()} / 10,000</span></div><textarea className="message-input" id="message-input" maxLength={10000} rows={8} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={'Paste a suspicious email or SMS here…\n\nAvoid including real passwords, one-time codes, or private personal information.'} /><div className="message-editor-foot"><span><LockKeyhole size={13} /> Content is not stored in your activity history</span><span>{message.length} characters</span></div><button className="button button-primary action-button" onClick={scanMessage} disabled={busy || !message.trim()}>{busy ? <RefreshCw className="spin" size={17} /> : <ScanSearch size={17} />}{busy ? 'Analyzing message…' : 'Analyze message'}<ArrowRight size={15} /></button>{result?.type === 'message' && <ResultPanel result={result} />}
        </ToolPage>}
        {active === 'history' && <HistoryPage items={activity} storage={stats?.storage} />}
        {active === 'analytics' && <AnalyticsPage stats={stats} health={health} />}
        {(active === 'vault' || active === 'integrity') && <VaultPage tab={active === 'integrity' ? 'integrity' : vaultTab} setTab={(t) => { setVaultTab(t); navigate(t === 'integrity' ? '/dashboard/integrity' : '/dashboard/vault', t === 'integrity' ? undefined : t); }} busy={busy} error={error} secret={secret} setSecret={setSecret} pass={pass} setPass={setPass} showPass={showPass} setShowPass={setShowPass} encryptText={encryptText} envelope={envelope} setEnvelope={setEnvelope} decryptText={decryptText} plain={plain} file={file} setFile={setFile} fileEnvelope={fileEnvelope} setFileEnvelope={setFileEnvelope} filePass={filePass} setFilePass={setFilePass} encryptFile={encryptFile} decryptFile={decryptFile} fileInput={fileInput} integrityText={integrityText} setIntegrityText={setIntegrityText} integrityKey={integrityKey} setIntegrityKey={setIntegrityKey} integrityTag={integrityTag} setIntegrityTag={setIntegrityTag} integrityResult={integrityResult} integrityFile={integrityFile} setIntegrityFile={setIntegrityFile} integrityFileTag={integrityFileTag} setIntegrityFileTag={setIntegrityFileTag} generateTextHmac={generateTextHmac} verifyTextHmac={verifyTextHmac} generateFileHmac={generateFileHmac} verifyFileHmac={verifyFileHmac} />}
        <div className="dash-footer"><span>CIPHERMIND · SECURITY INTELLIGENCE</span><span>LOCAL-FIRST · ACADEMIC DEMONSTRATION</span></div>
      </div>
    </main>
  </div>;
}

function Overview({ stats, health, navigate, url, setUrl, busy, scanUrl, result, error }) {
  const metrics = [
    { label: 'URLs analyzed', value: stats?.total_urls ?? '—', meta: 'Total URL scans', icon: Link2, tone: 'emerald' },
    { label: 'Potential threats', value: stats?.malicious_urls ?? '—', meta: 'Suspicious or phishing URLs', icon: ShieldAlert, tone: 'danger' },
    { label: 'Safe URLs', value: stats?.safe_urls ?? '—', meta: 'Classified safe by the model', icon: ShieldCheck, tone: 'teal' },
    { label: 'Messages reviewed', value: stats?.messages_analyzed ?? '—', meta: 'Message content is not retained', icon: MessageSquareText, tone: 'neutral' },
    { label: 'Files encrypted', value: stats?.files_encrypted ?? '—', meta: 'AES-256-GCM protection', icon: FileLock2, tone: 'emerald' },
  ];
  const signals = [
    { title: 'URL detection model', note: health?.models?.url ? 'Available for local analysis' : 'Model unavailable', okay: health?.models?.url, icon: Radar },
    { title: 'Message analysis model', note: health?.models?.message ? 'Available for local analysis' : 'Model unavailable', okay: health?.models?.message, icon: MessageSquareText },
    { title: 'API service', note: health?.status === 'ok' ? 'Connected to the frontend' : 'Start the local Flask service', okay: health?.status === 'ok', icon: Server },
    { title: 'Database connection', note: health?.mongodb ? 'MongoDB connected' : 'Local demo storage active', okay: health?.mongodb, icon: Database },
  ];
  return <>
    <section className="dash-welcome"><div className="welcome-copy"><div className="section-kicker"><span className="eyebrow-dot" /> URL THREAT CHECK</div><h1>Check the link<br />before you <span>click.</span></h1><p>Run a URL-only model assessment. Ambiguous results stay marked for further verification.</p><form className="overview-scan-form" onSubmit={(e) => { e.preventDefault(); if (url.trim() && !busy) scanUrl(); }}><div className="url-input-wrap"><Globe2 size={17} /><input aria-label="URL to scan" value={url} maxLength={2048} onChange={(e) => setUrl(e.target.value)} placeholder="Paste a website URL"/><button type="button" aria-label="Clear URL" onClick={() => setUrl('')} disabled={!url}><X size={15} /></button></div><button className="button button-primary" type="submit" disabled={busy || !url.trim()}>{busy ? <RefreshCw className="spin" size={15}/> : <ScanSearch size={15}/>} {busy ? 'Analyzing…' : 'Analyze URL'}</button></form>{error && <InlineError message={error}/>}</div><div className="welcome-visual"><div className="welcome-radar"><ShieldCheck size={37} /></div><div className="welcome-visual-note"><i /> URL-ONLY MODEL · LOCAL API</div></div></section>
    {result && <ResultPanel result={result} />}
    <div className="dash-section-heading"><div><div className="section-kicker">YOUR WORKSPACE</div><h2>Security activity</h2></div><span className="data-source"><span /> Live backend data · {stats?.storage || 'checking'}</span></div>
    <div className="metric-grid">{metrics.map(({ label, value, meta, icon: Icon, tone }) => <article className="metric-card" key={label}><div className={`metric-icon ${tone}`}><Icon size={18} /></div><div className="metric-label">{label}</div><strong>{value}</strong><small>{meta}</small></article>)}</div>
    <div className="overview-lower"><section className="dash-panel activity-panel"><div className="panel-heading"><div><h3>Recent activity</h3><p>Persisted events · sensitive content is omitted</p></div><Activity size={17} /></div>{!stats?.recent_activity?.length ? <EmptyState icon={Activity} title="Nothing to report yet" text="Your scans and security actions will appear here." /> : <div className="activity-list">{stats.recent_activity.map((item, i) => <div className="activity-row" key={`${item.created_at}-${i}`}><span className="activity-type-icon">{activityIcon(item.kind)}</span><div className="activity-detail"><b>{(item.kind || 'activity').replaceAll('_', ' ')}</b><small>{item.classification || item.summary || 'Completed'}</small></div><span className="activity-badge">{item.classification || (item.kind?.includes('scan') ? 'Analyzed' : 'Complete')}</span><time>{formatTime(item.created_at)}</time></div>)}</div>}</section>
      <section className="dash-panel system-panel"><div className="panel-heading"><div><h3>System status</h3><p>Current local service availability</p></div><Activity size={17} /></div><div className="system-list">{signals.map(({ title, note, okay, icon: Icon }) => <div className="system-row" key={title}><span className="system-icon"><Icon size={16} /></span><span className="system-copy"><b>{title}</b><small>{note}</small></span><span className={`system-state${okay ? ' okay' : ''}`}><i />{okay ? 'Ready' : title === 'Database connection' ? 'Demo mode' : 'Offline'}</span></div>)}</div><div className="model-note"><CircleAlert size={15} /><span>URL model: {health?.models?.dataset || 'training dataset unavailable'} ({health?.models?.dataset_rows?.toLocaleString?.() || '—'} rows). Results are indicators, never proof that a site is safe.</span></div></section></div>
    <section className="tool-shortcuts"><div className="shortcut-heading"><div><div className="section-kicker">SECURITY WORKSPACE</div><h2>More tools</h2></div><span>All results come from the connected backend</span></div><div className="shortcut-grid"><Shortcut icon={MessageSquareText} title="Analyze a message" detail="Check for phishing and social engineering patterns" onClick={() => navigate('/dashboard/message-scanner')} /><Shortcut icon={LockKeyhole} title="Protect a file or message" detail="Encrypt and verify your data" onClick={() => navigate('/dashboard/vault')} /><Shortcut icon={History} title="Review scan history" detail="Browse persisted activity summaries" onClick={() => navigate('/dashboard/history')} /></div></section>
  </>;
}

function HistoryPage({ items, storage }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const filtered = useMemo(() => items.filter((item) => {
    const matchesKind = kind === 'all' || (kind === 'url' ? item.kind === 'url_scan' : kind === 'message' ? item.kind === 'message_scan' : item.kind?.startsWith('integrity') || item.kind?.includes('encryption'));
    const haystack = `${item.kind || ''} ${item.summary || ''} ${item.classification || ''}`.toLowerCase();
    return matchesKind && haystack.includes(query.trim().toLowerCase());
  }), [items, query, kind]);
  return <div className="data-page"><div className="data-page-heading"><div><div className="section-kicker">AUDIT / ACTIVITY</div><h1>Scan history</h1><p>Latest persisted activity summaries. Message text, passphrases, and integrity keys are omitted.</p></div><span className="storage-chip"><Database size={14}/>{storage || 'checking storage'}</span></div><section className="dash-panel history-panel"><div className="history-controls"><label className="history-search"><Search size={16}/><input aria-label="Search scan history" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter activity…" /></label><div className="history-filters" aria-label="Filter activity type">{[['all','All'],['url','URL scans'],['message','Messages'],['security','Vault & integrity']].map(([id,label]) => <button key={id} className={kind === id ? 'active' : ''} onClick={() => setKind(id)}>{label}</button>)}</div></div><div className="history-count">Showing {filtered.length} of {items.length} recent records · {storage || 'storage status unavailable'}</div>{filtered.length ? <div className="history-table-wrap"><table className="history-table"><thead><tr><th>Activity</th><th>Outcome</th><th>Summary</th><th>Timestamp</th></tr></thead><tbody>{filtered.map((item,index) => <tr key={`${item.created_at}-${index}`}><td><span className="history-kind-icon">{activityIcon(item.kind)}</span>{(item.kind || 'activity').replaceAll('_',' ')}</td><td><span className={`history-outcome ${item.classification === 'Safe' ? 'outcome-safe' : item.classification === 'Suspicious' || item.classification === 'Phishing' ? 'outcome-danger' : item.classification === 'Needs Further Verification' ? 'outcome-warn' : ''}`}>{item.classification || 'Recorded'}</span></td><td>{item.summary || 'Sensitive content omitted'}</td><td>{formatTime(item.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState icon={History} title={query || kind !== 'all' ? 'No matching activity' : 'No activity recorded'} text={query || kind !== 'all' ? 'Try another filter or search phrase.' : 'URL scans, message scans, and vault actions will appear here.'} />}</section></div>;
}

function AnalyticsPage({ stats, health }) {
  const total = stats?.total_urls || 0;
  const rows = [
    { label: 'Safe', value: stats?.safe_urls || 0, tone: 'bar-safe' },
    { label: 'Suspicious', value: stats?.malicious_urls || 0, tone: 'bar-danger' },
    { label: 'Needs further verification', value: stats?.needs_verification_urls || 0, tone: 'bar-warn' },
  ];
  return <div className="data-page"><div className="data-page-heading"><div><div className="section-kicker">REPORTING / WORKSPACE</div><h1>Analytics</h1><p>Counts reflect recorded backend activity. No synthetic events or sample totals are shown.</p></div><span className="storage-chip"><Database size={14}/>{stats?.storage || 'checking'}</span></div><div className="analytics-summary"><article className="metric-card"><div className="metric-icon emerald"><Link2 size={18}/></div><div className="metric-label">URLs scanned</div><strong>{stats?.total_urls ?? '—'}</strong><small>Recorded URL assessments</small></article><article className="metric-card"><div className="metric-icon teal"><MessageSquareText size={18}/></div><div className="metric-label">Messages analyzed</div><strong>{stats?.messages_analyzed ?? '—'}</strong><small>Message text is not retained</small></article><article className="metric-card"><div className="metric-icon neutral"><FileLock2 size={18}/></div><div className="metric-label">Files encrypted</div><strong>{stats?.files_encrypted ?? '—'}</strong><small>AES-256-GCM activity records</small></article></div><div className="analytics-grid"><section className="dash-panel analytics-panel"><div className="panel-heading"><div><h3>URL assessment outcomes</h3><p>All recorded URL scans in the configured store</p></div><BarChart3 size={17}/></div>{total ? <div className="outcome-chart">{rows.map((row) => <div className="outcome-row" key={row.label}><div><span>{row.label}</span><b>{row.value.toLocaleString()}</b></div><div className="outcome-track"><i className={row.tone} style={{width:`${Math.min(100,(row.value/total)*100)}%`}} /></div><small>{((row.value/total)*100).toFixed(1)}%</small></div>)}</div> : <EmptyState icon={BarChart3} title="No URL scans yet" text="Run a scan to populate these outcome counts." />}<p className="analytics-footnote">Unclassified legacy records may cause outcome totals to be lower than total scans.</p></section><section className="dash-panel analytics-panel"><div className="panel-heading"><div><h3>Model & service status</h3><p>Current readiness from the backend health endpoint</p></div><Activity size={17}/></div><div className="analytics-status-list"><StatusRow label="URL model" value={health?.models?.url ? `${health.models.dataset_rows?.toLocaleString() || 'Trained'} dataset rows` : 'Unavailable'} okay={health?.models?.url}/><StatusRow label="Message model" value={health?.models?.message ? 'Available' : 'Unavailable'} okay={health?.models?.message}/><StatusRow label="API service" value={health?.status === 'ok' ? 'Connected' : 'Offline'} okay={health?.status === 'ok'}/><StatusRow label="Database" value={health?.mongodb ? 'MongoDB connected' : 'Local demonstration store'} okay={!!health?.mongodb}/></div><div className="model-note"><CircleAlert size={15}/><span>Metrics describe this labeled dataset and local activity. They do not establish that an individual site is safe.</span></div></section></div></div>;
}

function StatusRow({ label, value, okay }) { return <div className="system-row"><span className="system-copy"><b>{label}</b></span><span className={`system-state${okay ? ' okay' : ''}`}><i/>{value}</span></div>; }

function ToolPage({ icon: Icon, eyebrow, title, desc, error, children }) {
  return <div className="tool-page"><div className="tool-page-heading"><span className="tool-page-icon"><Icon size={22} /></span><div><div className="section-kicker">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div></div><section className="dash-panel tool-form-panel">{children}{error && <InlineError message={error} />}</section><div className="tool-disclaimer"><Shield size={15} /><span>Analysis runs through your configured local CipherMind backend. Never treat a model prediction as a guarantee.</span></div></div>;
}

function ResultPanel({ result }) {
  const isMessage = result.type === 'message';
  const state = result.label === 'Safe' ? 'safe' : result.label === 'Suspicious' || result.label === 'Phishing' ? 'suspicious' : 'uncertain';
  const hasRisk = Number.isFinite(result.risk);
  return <section className={`scan-result result-${state}`} aria-live="polite"><div className="result-head"><span className="result-status-icon">{state === 'safe' ? <CheckCircle2 size={20} /> : state === 'suspicious' ? <ShieldAlert size={20} /> : <CircleAlert size={20} />}</span><div className="result-title"><small>{isMessage ? 'MESSAGE ASSESSMENT' : 'URL ASSESSMENT'}</small><h3>{result.label}</h3></div><div className="risk-number">{hasRisk ? <><b>{result.risk}%</b><small>model phishing estimate</small></> : <><b>Not scored</b><small>ambiguous hostname</small></>}</div></div>{!isMessage && <div className="result-url"><span>SUBMITTED URL</span><code>{result.submitted_url || '—'}</code></div>}{hasRisk && <div className="risk-track"><span style={{ width: `${Math.max(0, Math.min(result.risk, 100))}%` }} /></div>}<div className="result-level"><span>Model output</span><b>{result.prediction || result.label || 'Not assessed'}</b>{Number.isFinite(result.confidence) && <><span className="result-divider" /><span>Calibrated confidence</span><b>{result.confidence}%</b></>}<span className="result-timestamp"><CalendarDays size={12}/>{result.timestamp ? new Date(result.timestamp).toLocaleString() : ''}</span></div>{result.explanation && <p className="result-explanation">{result.explanation}</p>}{result.indicators?.length > 0 && <div className="indicator-box"><b>{isMessage ? 'Detected message indicators' : 'Observed URL characteristics'}</b><ul>{result.indicators.map((indicator) => <li key={indicator}>{indicator}</li>)}</ul></div>}{result.features && <details className="feature-details"><summary>View extracted URL features</summary><div>{Object.entries(result.features).map(([name, value]) => <span key={name}>{name}<b>{value}</b></span>)}</div></details>}<p className="result-warning">{result.warning}</p></section>;
}

function VaultPage(props) {
  const tabs = [{ id: 'text', label: 'Text vault', icon: FileText }, { id: 'file', label: 'File vault', icon: FileLock2 }, { id: 'integrity', label: 'Integrity check', icon: Fingerprint }];
  const { tab, setTab, busy, error } = props;
  return <div className="tool-page vault-page"><div className="tool-page-heading"><span className="tool-page-icon">{tab === 'integrity' ? <Fingerprint size={22} /> : <LockKeyhole size={22} />}</span><div><div className="section-kicker">PROTECT / VERIFY</div><h1>{tab === 'integrity' ? 'Integrity verification' : 'Secure vault'}</h1><p>{tab === 'integrity' ? 'Generate and verify HMAC-SHA256 tags for text or files.' : 'Encrypt confidential data and check its integrity with CipherMind.'}</p></div></div><div className="vault-tabs" role="tablist">{tabs.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? 'selected' : ''} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}><Icon size={16} />{label}</button>)}</div>
    {tab === 'text' && <section className="dash-panel tool-form-panel"><div className="vault-form-title"><div><h2>Text encryption</h2><p>A fresh random salt and nonce are used for every encryption.</p></div><span className="crypto-tag"><LockKeyhole size={13} /> AES-256-GCM</span></div><label className="field-label" htmlFor="secret-text">Text to protect</label><textarea className="message-input vault-textarea" id="secret-text" rows={6} value={props.secret} onChange={(e) => props.setSecret(e.target.value)} placeholder="Enter the sensitive text you want to encrypt…" /><label className="field-label spaced" htmlFor="text-password">Passphrase</label><PasswordField id="text-password" value={props.pass} setValue={props.setPass} visible={props.showPass} setVisible={props.setShowPass} placeholder="At least 10 characters" /><p className="form-hint">CipherMind does not store your passphrase. Keep it safe: it is required to decrypt your envelope.</p><button className="button button-primary action-button" disabled={busy || !props.secret.trim() || props.pass.length < 10} onClick={props.encryptText}>{busy ? <RefreshCw className="spin" size={17} /> : <LockKeyhole size={17} />}{busy ? 'Encrypting…' : 'Encrypt text'}<ArrowRight size={15} /></button>{props.envelope && <div className="vault-output"><div className="output-heading"><div><CheckCircle2 size={17} /><b>Encrypted envelope created</b></div><button className="mini-action" onClick={() => copyText(JSON.stringify(props.envelope, null, 2))}><Copy size={14} /> Copy JSON</button></div><pre>{JSON.stringify(props.envelope, null, 2)}</pre><label className="field-label spaced">Decrypt this envelope</label><div className="output-actions"><button className="button button-outline" disabled={busy} onClick={props.decryptText}>{busy ? <RefreshCw className="spin" size={16} /> : <ShieldCheck size={16} />} Verify & decrypt</button><button className="mini-action" onClick={() => download(JSON.stringify(props.envelope, null, 2), 'ciphermind-envelope.json', 'application/json')}><Download size={14} /> Download envelope</button></div>{props.plain && <div className="decrypted-output"><span><CheckCircle2 size={16} /> Authenticated and decrypted</span><p>{props.plain}</p></div>}</div>}<div className="crypto-explainer"><ShieldCheck size={17} /><span><b>Authenticated encryption</b>AES-GCM detects ciphertext changes and rejects incorrect passphrases. The key is derived for this operation and never returned by the API.</span></div>{error && <InlineError message={error} />}</section>}
    {tab === 'file' && <FileVault {...props} />}
    {tab === 'integrity' && <IntegrityVault {...props} />}
  </div>;
}

function PasswordField({ id, value, setValue, visible, setVisible, placeholder }) {
  return <div className="password-field"><input id={id} type={visible ? 'text' : 'password'} value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} autoComplete="new-password" /><button type="button" aria-label={visible ? 'Hide passphrase' : 'Show passphrase'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>;
}

function FileVault(props) {
  const [importError, setImportError] = useState('');
  const drop = (event) => { event.preventDefault(); props.setFile(event.dataTransfer.files?.[0] || null); props.setFileEnvelope(null); };
  const importEnvelope = async (selected) => {
    if (!selected) return;
    try { props.setFileEnvelope(JSON.parse(await selected.text())); props.setFile(null); setImportError(''); }
    catch { props.setFileEnvelope(null); setImportError('That file is not a valid CipherMind encrypted envelope.'); }
  };
  const selectFile = (selected) => {
    if (selected?.name.toLowerCase().endsWith('.cmind')) importEnvelope(selected);
    else { props.setFile(selected || null); props.setFileEnvelope(null); setImportError(''); }
  };
  return <section className="dash-panel tool-form-panel"><div className="vault-form-title"><div><h2>File protection</h2><p>Encrypt a file or import an encrypted envelope to decrypt it.</p></div><span className="crypto-tag"><LockKeyhole size={13} /> AES-256-GCM</span></div><input ref={props.fileInput} hidden type="file" onChange={(e) => selectFile(e.target.files?.[0])} /><button className={`dropzone${props.file ? ' file-selected' : ''}`} onClick={() => props.fileInput.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={drop}><span className="dropzone-icon"><Download size={21} /></span><b>{props.file?.name || props.fileEnvelope?.name || 'Drop a file here or browse'}</b><small>{props.fileEnvelope ? 'Encrypted CipherMind envelope selected' : props.file ? `${formatBytes(props.file.size)} · Ready to encrypt` : 'Choose any file up to 6 MB, or select a .cmind JSON envelope to decrypt'}</small></button><label className="field-label spaced" htmlFor="file-password">Passphrase</label><PasswordField id="file-password" value={props.filePass} setValue={props.setFilePass} visible={props.showPass} setVisible={props.setShowPass} placeholder="At least 10 characters" />{props.fileEnvelope ? <div className="file-action-row"><button className="button button-primary action-button" disabled={props.busy || props.filePass.length < 10} onClick={props.decryptFile}>{props.busy ? <RefreshCw className="spin" size={16} /> : <ShieldCheck size={17} />}Decrypt & download</button><button className="mini-action" onClick={() => { props.setFileEnvelope(null); props.fileInput.current.value = ''; }}>Choose another file</button></div> : <button className="button button-primary action-button" disabled={props.busy || !props.file || props.file.size > 6 * 1024 * 1024 || props.filePass.length < 10} onClick={props.encryptFile}>{props.busy ? <RefreshCw className="spin" size={17} /> : <FileLock2 size={17} />}{props.busy ? 'Encrypting file…' : 'Encrypt file'}<ArrowRight size={15} /></button>}{props.file && props.file.size > 6 * 1024 * 1024 && <InlineError message="This file exceeds the 6 MB encryption limit." />}{importError && <InlineError message={importError} />}{props.fileEnvelope && <div className="file-envelope-note"><FileLock2 size={16} /><span>Encrypted file imported. Decryption authenticates the contents before saving the original file.</span></div>}{props.error && <InlineError message={props.error} />}</section>;
}

function IntegrityVault(props) {
  return <div className="integrity-layout"><section className="dash-panel tool-form-panel"><div className="vault-form-title"><div><h2>Text integrity</h2><p>Generate or verify a keyed HMAC tag for text.</p></div><span className="crypto-tag"><Fingerprint size={13} /> HMAC-SHA256</span></div><label className="field-label" htmlFor="integrity-text">Text to authenticate</label><textarea className="message-input vault-textarea" id="integrity-text" rows={5} value={props.integrityText} onChange={(e) => props.setIntegrityText(e.target.value)} placeholder="Enter the text you want to authenticate…" /><label className="field-label spaced" htmlFor="integrity-key">Independent integrity key</label><PasswordField id="integrity-key" value={props.integrityKey} setValue={props.setIntegrityKey} visible={props.showPass} setVisible={props.setShowPass} placeholder="At least 10 characters" /><div className="button-row"><button className="button button-primary" disabled={props.busy || !props.integrityText || props.integrityKey.length < 10} onClick={props.generateTextHmac}>{props.busy ? <RefreshCw className="spin" size={16} /> : <Fingerprint size={16} />}Generate HMAC</button>{props.integrityTag && <button className="button button-outline" disabled={props.busy} onClick={props.verifyTextHmac}>Verify tag <Check size={15} /></button>}</div>{props.integrityTag && <HashOutput value={props.integrityTag} onCopy={() => copyText(props.integrityTag)} />}{props.integrityResult && <VerificationResult value={props.integrityResult} />}{props.error && <InlineError message={props.error} />}<div className="crypto-explainer"><Fingerprint size={17} /><span><b>Integrity is not encryption</b>HMAC confirms authenticity and detects changes when you trust the secret key. Keep it separate from your encryption passphrase.</span></div></section>
    <section className="dash-panel tool-form-panel file-integrity-panel"><div className="vault-form-title"><div><h2>File integrity</h2><p>Authenticate file bytes with a separate key.</p></div><FileLock2 size={18} /></div><label className="dropzone compact-drop"><input type="file" onChange={(e) => { props.setIntegrityFile(e.target.files?.[0] || null); props.setIntegrityFileTag(''); }} /><span className="dropzone-icon"><FileText size={19} /></span><b>{props.integrityFile?.name || 'Choose a file to verify'}</b><small>{props.integrityFile ? `${formatBytes(props.integrityFile.size)} selected` : 'File contents are processed locally by the API'}</small></label><div className="button-row"><button className="button button-primary" disabled={props.busy || !props.integrityFile || props.integrityFile.size > 6 * 1024 * 1024 || props.integrityKey.length < 10} onClick={props.generateFileHmac}><Fingerprint size={16} />Generate file HMAC</button>{props.integrityFileTag && <button className="button button-outline" disabled={props.busy} onClick={props.verifyFileHmac}>Verify file</button>}</div>{props.integrityFile?.size > 6 * 1024 * 1024 && <InlineError message="Choose a file smaller than 6 MB." />}{props.integrityFileTag && <HashOutput value={props.integrityFileTag} onCopy={() => copyText(props.integrityFileTag)} />}{props.integrityResult && <VerificationResult value={props.integrityResult} />}{props.error && <InlineError message={props.error} />}</section></div>;
}

function HashOutput({ value, onCopy }) { return <div className="hash-output"><span>HMAC-SHA256</span><code>{value}</code><button aria-label="Copy HMAC" onClick={onCopy}><Copy size={14} /></button></div>; }
function VerificationResult({ value }) { return <div className={`verification-result${value.valid ? ' verified' : ' mismatch'}`}><span>{value.valid ? <CheckCircle2 size={17} /> : <CircleAlert size={17} />}</span><div><b>{value.valid ? 'Integrity verified' : 'Verification failed'}</b><small>{value.valid ? 'The content matches this HMAC.' : 'Content, key, or tag does not match.'}</small></div></div>; }
function InlineError({ message }) { return <div className="inline-error" role="alert"><CircleAlert size={16} />{message}</div>; }
function EmptyState({ icon: Icon, title, text }) { return <div className="empty-state"><span><Icon size={21} /></span><b>{title}</b><p>{text}</p></div>; }
function Shortcut({ icon: Icon, title, detail, onClick }) { return <button className="shortcut-card" onClick={onClick}><span className="shortcut-icon"><Icon size={17} /></span><span><b>{title}</b><small>{detail}</small></span><ArrowUpRight size={16} /></button>; }

function activityIcon(kind = '') { if (kind.includes('url')) return <Link2 size={15} />; if (kind.includes('message')) return <MessageSquareText size={15} />; if (kind.includes('integrity')) return <Fingerprint size={15} />; return <LockKeyhole size={15} />; }
function formatTime(value) { if (!value) return '—'; const date = new Date(value); return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`; }
function formatBytes(size) { if (size < 1024) return `${size} B`; if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`; return `${(size / (1024 * 1024)).toFixed(1)} MB`; }
async function copyText(value) { try { await navigator.clipboard.writeText(value); } catch { /* Clipboard permission may be unavailable in insecure contexts. */ } }
function toBase64(buffer) { const bytes = new Uint8Array(buffer); let binary = ''; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); }
function download(content, name, type) { const blob = new Blob([content], { type }); const href = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = href; anchor.download = name; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(href), 1000); }
