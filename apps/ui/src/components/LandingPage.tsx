import { useState, type FormEvent } from 'react';

type LandingPageProps = {
  online: boolean;
  email: string;
  password: string;
  name: string;
  error: string;
  submitting: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onNameChange: (value: string) => void;
  onLogin: (event: FormEvent<HTMLFormElement>) => void;
  onSignUp: (event: FormEvent<HTMLFormElement>) => void;
};

export function LandingPage({
  online,
  email,
  password,
  name,
  error,
  submitting,
  onEmailChange,
  onPasswordChange,
  onNameChange,
  onLogin,
  onSignUp
}: LandingPageProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');

  return (
    <main className="public-site">
      <header className="public-header">
        <a className="public-brand" href="#home" aria-label="PharmaFMS home">
          <span className="public-brand-mark">F</span>
          <span className="public-brand-copy"><strong>PharmaFMS</strong><small>Factory operations</small></span>
        </a>
        <nav className="public-nav" aria-label="Main navigation">
          <a href="#capabilities">Capabilities</a>
          <a href="#compliance">Quality &amp; compliance</a>
          <a href="#about">About FMS</a>
        </nav>
        <div className="public-header-actions">
          <button className="public-login-link" onClick={() => setAuthMode('login')}>Sign in</button>
          <button className="public-header-cta" onClick={() => setAuthMode('signup')}>Create account <span aria-hidden="true">↗</span></button>
        </div>
      </header>

      <section className="public-hero" id="home">
        <div className="public-hero-copy">
          <div className="public-kicker"><span className="kicker-line" /> ONE CONNECTED VIEW OF YOUR PLANT</div>
          <h1>Make every batch<br />a <em>confident</em> one.</h1>
          <p className="public-hero-description">
            Bring production, quality, inventory and maintenance into one clear workspace—built for the pace and precision of pharmaceutical manufacturing.
          </p>
          <div className="public-hero-actions">
            <a className="public-primary-link" href="#access">Get started <span aria-hidden="true">→</span></a>
            <a className="public-secondary-link" href="#capabilities"><span className="play-icon" aria-hidden="true">↓</span> Explore the platform</a>
          </div>

          <div className="public-trust-row" id="compliance">
            <div className="trust-icon" aria-hidden="true">✓</div>
            <div><strong>Quality-led operations</strong><span>Designed around GMP workflows and traceable records</span></div>
          </div>
        </div>

        <div className="public-visual-column">
          <div className="plant-artwork" aria-label="Illustration of a modern pharmaceutical manufacturing facility">
            <div className="artwork-orbit orbit-one" />
            <div className="artwork-orbit orbit-two" />
            <div className="artwork-sun" />
            <div className="factory-building building-back"><span /><span /><span /></div>
            <div className="factory-building building-main">
              <div className="factory-roof" />
              <div className="factory-windows"><i /><i /><i /><i /><i /><i /></div>
              <div className="factory-door" />
            </div>
            <div className="factory-stack"><span className="stack-smoke smoke-one" /><span className="stack-smoke smoke-two" /></div>
            <div className="factory-ground" />
            <div className="artwork-label"><span className="label-dot" /> BUILT FOR PHARMA OPERATIONS</div>
          </div>

          <div className="mini-dashboard" aria-label="FMS workspace modules">
            <div className="mini-dashboard-top"><div><span className="mini-overline">WORKSPACE OVERVIEW</span><strong>Operations at a glance</strong></div><span className={`mini-status ${online ? 'is-online' : ''}`}><i />{online ? 'Connected' : 'Ready'}</span></div>
            <div className="mini-module-grid">
              <div className="mini-module"><span className="module-icon batch-icon">B</span><span><strong>Batch control</strong><small>Traceability &amp; status</small></span><b>↗</b></div>
              <div className="mini-module"><span className="module-icon quality-icon">Q</span><span><strong>Quality &amp; SOPs</strong><small>Reviews &amp; procedures</small></span><b>↗</b></div>
              <div className="mini-module"><span className="module-icon inventory-icon">I</span><span><strong>Inventory</strong><small>Materials &amp; movement</small></span><b>↗</b></div>
              <div className="mini-module"><span className="module-icon equipment-icon">E</span><span><strong>Equipment care</strong><small>Maintenance planning</small></span><b>↗</b></div>
            </div>
          </div>
        </div>

        <aside className="access-card" id="access" aria-labelledby="access-title">
          <div className="access-card-heading">
            <span className="access-overline">YOUR OPERATIONS, CONNECTED</span>
            <h2 id="access-title">{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p>{authMode === 'login' ? 'Sign in to continue to your FMS workspace.' : 'Set up access to your manufacturing workspace.'}</p>
          </div>
          <div className="auth-switch" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={authMode === 'login'} className={authMode === 'login' ? 'is-selected' : ''} onClick={() => setAuthMode('login')}>Sign in</button>
            <button type="button" role="tab" aria-selected={authMode === 'signup'} className={authMode === 'signup' ? 'is-selected' : ''} onClick={() => setAuthMode('signup')}>Sign up</button>
          </div>

          <form className="access-form" onSubmit={authMode === 'login' ? onLogin : onSignUp}>
            {authMode === 'signup' && <label>Full name<input type="text" value={name} onChange={(event) => onNameChange(event.target.value)} placeholder="Your name" autoComplete="name" maxLength={120} required /></label>}
            <label>Work email<input type="email" value={email} onChange={(event) => onEmailChange(event.target.value)} placeholder="you@company.com" autoComplete="email" required /></label>
            <label>Password<input type="password" value={password} onChange={(event) => onPasswordChange(event.target.value)} placeholder={authMode === 'signup' ? 'At least 8 characters' : 'Enter your password'} autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength={authMode === 'signup' ? 8 : undefined} required /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="access-submit" type="submit" disabled={submitting}>
              {submitting ? (authMode === 'login' ? 'Signing in…' : 'Creating account…') : (authMode === 'login' ? 'Sign in to FMS' : 'Create account')}
              {!submitting && <span aria-hidden="true">→</span>}
            </button>
          </form>
          <div className="access-security"><span aria-hidden="true">▣</span> Secure access to your plant workspace</div>
          <div className="access-help">{authMode === 'login' ? 'New to PharmaFMS?' : 'Already have an account?'} <button onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}>{authMode === 'login' ? 'Create an account' : 'Sign in'}</button></div>
        </aside>
      </section>

      <section className="capabilities-section" id="capabilities">
        <div className="capabilities-intro" id="about"><span>THE FMS ADVANTAGE</span><h2>From material receipt<br />to batch release.</h2><p>Keep your teams aligned with the information and workflows they rely on every day.</p></div>
        <article className="capability-card"><span className="capability-number">01</span><div className="capability-symbol symbol-teal">↗</div><h3>Trace every batch</h3><p>Follow production status, formulations and batch records from one operational view.</p></article>
        <article className="capability-card"><span className="capability-number">02</span><div className="capability-symbol symbol-blue">✓</div><h3>Keep quality moving</h3><p>Coordinate SOPs, approvals and follow-up workflows with clear ownership.</p></article>
        <article className="capability-card"><span className="capability-number">03</span><div className="capability-symbol symbol-amber">⌁</div><h3>Stay ahead of supply</h3><p>Manage raw materials, stock movements and equipment care in the same workspace.</p></article>
      </section>

      <footer className="public-footer"><a className="public-brand footer-brand" href="#home"><span className="public-brand-mark">F</span><span className="public-brand-copy"><strong>PharmaFMS</strong><small>Factory operations</small></span></a><span>Pharmaceutical manufacturing, made more visible.</span><span>© {new Date().getFullYear()} PharmaFMS</span></footer>
    </main>
  );
}
