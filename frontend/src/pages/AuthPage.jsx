import { useState } from 'react';
import { api } from '../api.js';

const emptyRegistration = {
  name: '', student_or_employee_id: '', email: '', department: '',
  year_of_study: '', designation: '', password: '', confirm_password: '',
};

export default function AuthPage({ onLogin }) {
  const [view, setView] = useState(new URLSearchParams(window.location.search).has('reset') ? 'reset' : 'login');
  const [role, setRole] = useState('Student');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [registration, setRegistration] = useState(emptyRegistration);
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const changeView = (next) => { setError(''); setNotice(''); setView(next); };
  const updateRegistration = (key, value) => setRegistration((current) => ({ ...current, [key]: value }));

  const handleLogin = async (event) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      const result = await api.login({ identifier, password, role, remember_me: rememberMe });
      await onLogin(result.user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const handleRegister = async (event) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      const result = await api.register({ ...registration, role });
      setNotice(result.message);
      setRegistration(emptyRegistration);
      setView('login');
      setIdentifier(registration.email);
      setRole(role);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const handleForgot = async (event) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try { const result = await api.forgotPassword(forgotEmail); setNotice(result.message); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const handleReset = async (event) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      const result = await api.resetPassword({
        token: new URLSearchParams(window.location.search).get('reset'),
        password: resetPassword,
        confirm_password: resetConfirm,
      });
      setNotice(result.message);
      setResetPassword(''); setResetConfirm('');
      window.history.replaceState({}, '', window.location.pathname);
      setView('login');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <main className="auth-shell">
      <section className="auth-aside">
        <div className="auth-brand-mark">SC</div>
        <p className="eyebrow">CAMPUS SERVICES PORTAL</p>
        <h1>Make every campus resource count.</h1>
        <p>One secure place to discover, reserve, and manage classrooms, labs, halls, and shared equipment.</p>
        <div className="auth-feature-list">
          <span>✓ Verified campus accounts</span>
          <span>✓ Conflict-aware resource booking</span>
          <span>✓ Transparent approval workflow</span>
        </div>
        <div className="auth-aside-foot">Smart Campus Resource Booking System</div>
      </section>

      <section className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-title"><span className="brand-mark">SC</span><strong>Smart Campus</strong></div>
          {view === 'login' && <>
            <div className="page-head auth-heading"><p className="eyebrow">WELCOME BACK</p><h2>Sign in to your account</h2><p className="muted">Use your registered campus credentials to continue.</p></div>
            <div className="role-switch" role="group" aria-label="Select account role">
              {['Student', 'Faculty', 'Admin'].map((item) => <button key={item} type="button" className={role === item ? 'role-active' : ''} onClick={() => setRole(item)}>{item}</button>)}
            </div>
            {error && <div className="banner banner-error" role="alert">{error}</div>}
            {notice && <div className="banner banner-ok" role="status">{notice}</div>}
            <form className="form" onSubmit={handleLogin}>
              <label>Email address or campus ID<input value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" placeholder="name@college.edu or USN / Employee ID" required /></label>
              <label>Password
                <div className="password-wrap"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /><button type="button" className="show-password" onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Hide' : 'Show'}</button></div>
              </label>
              <div className="auth-options"><label className="check-label"><input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} /> Remember me</label><button className="text-button" type="button" onClick={() => changeView('forgot')}>Forgot password?</button></div>
              <button className="btn btn-primary btn-wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            </form>
            <p className="auth-switch-copy">New to Smart Campus? <button type="button" className="text-button" onClick={() => changeView('register')}>Create a Student or Faculty account</button></p>
            <p className="auth-note">Admin accounts are provisioned by the system administrator.</p>
          </>}

          {view === 'register' && <>
            <div className="page-head auth-heading"><p className="eyebrow">NEW ACCOUNT</p><h2>Create your campus account</h2><p className="muted">Your account will be activated after Admin approval.</p></div>
            <div className="role-switch" role="group" aria-label="Choose registration role">
              {['Student', 'Faculty'].map((item) => <button key={item} type="button" className={role === item ? 'role-active' : ''} onClick={() => setRole(item)}>{item}</button>)}
            </div>
            {error && <div className="banner banner-error" role="alert">{error}</div>}
            <form className="form registration-form" onSubmit={handleRegister}>
              <label>Full name<input value={registration.name} onChange={(e) => updateRegistration('name', e.target.value)} autoComplete="name" maxLength="100" required /></label>
              <label>{role === 'Student' ? 'Student USN / ID' : 'Faculty Employee ID'}<input value={registration.student_or_employee_id} onChange={(e) => updateRegistration('student_or_employee_id', e.target.value)} required /></label>
              <label>College email address<input type="email" value={registration.email} onChange={(e) => updateRegistration('email', e.target.value)} autoComplete="email" required /></label>
              <label>Department / Branch<input value={registration.department} onChange={(e) => updateRegistration('department', e.target.value)} required /></label>
              {role === 'Student' ? <label>Year of study<select value={registration.year_of_study} onChange={(e) => updateRegistration('year_of_study', e.target.value)} required><option value="">Select year</option>{['1st Year', '2nd Year', '3rd Year', '4th Year', 'Other'].map((y) => <option key={y}>{y}</option>)}</select></label> : <label>Designation<input value={registration.designation} onChange={(e) => updateRegistration('designation', e.target.value)} placeholder="e.g. Assistant Professor" required /></label>}
              <div className="row"><label>Password<input type="password" value={registration.password} onChange={(e) => updateRegistration('password', e.target.value)} autoComplete="new-password" minLength="10" required /></label><label>Confirm password<input type="password" value={registration.confirm_password} onChange={(e) => updateRegistration('confirm_password', e.target.value)} autoComplete="new-password" required /></label></div>
              <p className="field-hint">Use at least 10 characters with uppercase, lowercase, and a number.</p>
              <button className="btn btn-primary btn-wide" disabled={busy}>{busy ? 'Submitting…' : 'Create account'}</button>
            </form>
            <p className="auth-switch-copy">Already registered? <button className="text-button" type="button" onClick={() => changeView('login')}>Back to sign in</button></p>
          </>}

          {view === 'forgot' && <>
            <div className="page-head auth-heading"><p className="eyebrow">ACCOUNT RECOVERY</p><h2>Reset your password</h2><p className="muted">We’ll email a one-time reset link to your registered address.</p></div>
            {error && <div className="banner banner-error" role="alert">{error}</div>}{notice && <div className="banner banner-ok" role="status">{notice}</div>}
            <form className="form" onSubmit={handleForgot}><label>Registered email address<input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required /></label><button className="btn btn-primary btn-wide" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></form>
            <p className="auth-switch-copy"><button className="text-button" type="button" onClick={() => changeView('login')}>Return to sign in</button></p>
          </>}

          {view === 'reset' && <>
            <div className="page-head auth-heading"><p className="eyebrow">SECURE PASSWORD RESET</p><h2>Choose a new password</h2><p className="muted">Reset links expire after 30 minutes and can only be used once.</p></div>
            {error && <div className="banner banner-error" role="alert">{error}</div>}{notice && <div className="banner banner-ok" role="status">{notice}</div>}
            <form className="form" onSubmit={handleReset}><label>New password<div className="password-wrap"><input type={showResetPassword ? 'text' : 'password'} value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} minLength="10" required /><button className="show-password" type="button" onClick={() => setShowResetPassword((v) => !v)}>{showResetPassword ? 'Hide' : 'Show'}</button></div></label><label>Confirm new password<input type="password" value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)} required /></label><p className="field-hint">At least 10 characters, including uppercase, lowercase, and a number.</p><button className="btn btn-primary btn-wide" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button></form>
          </>}
        </div>
      </section>
    </main>
  );
}
