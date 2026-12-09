import { useState } from 'react';
import type { AuthState } from '../hooks/useAuth.ts';
import type { Texts } from '../i18n.ts';

// Login form: presentation only, plus local state for the password visibility toggle.
// Data and authentication come from the auth group (useAuth); navigation comes from App props.
export interface LoginFormProps {
  t: Texts;
  auth: AuthState;
  onGoHome: () => void;
  onClose: () => void;
}
export default function LoginForm({ t, auth, onGoHome, onClose }: LoginFormProps) {
  const [showPass, setShowPass] = useState(false); // Password visibility toggle
  return (
    <div className="loginWrap">
      <form onSubmit={auth.adminLogin} className="loginCard">
        <div
          className="logoBlock loginLogoLink"
          role="button"
          tabIndex={0}
          title={t.home}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onGoHome();
            }
          }}
          onClick={onGoHome}
        >
          <div className="logo">
            <span className="az">AZ</span>
            <span className="art">art</span>
          </div>
          <div className="logoSub">
            <span className="logoName">ANNA ZUBAR</span>
            <span className="logoTag">Acrylic art</span>
          </div>
        </div>
        <h3 className="loginTitle">{t.adminLoginTitle}</h3>
        <p className="loginSubtitle">{t.loginSubtitle}</p>
        <label className="loginField">
          {t.adminEmail}
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="admin@example.com"
            value={auth.adminEmail}
            onChange={(e) => auth.setAdminEmail(e.target.value)}
          />
        </label>
        <label className="loginField">
          {t.adminPass}
          <span className="loginPassWrap">
            <input
              type={showPass ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={auth.adminPass}
              onChange={(e) => auth.setAdminPass(e.target.value)}
            />
            <button
              type="button"
              className="loginEyeBtn"
              aria-label={showPass ? t.hidePassword : t.showPassword}
              onClick={() => setShowPass((s) => !s)}
            >
              {showPass ? (
                <svg
                  className="loginEyeIcon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                  <path d="M3 3l18 18" />
                </svg>
              ) : (
                <svg
                  className="loginEyeIcon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </span>
        </label>
        {auth.loginError && (
          <p className="loginError" role="alert">
            {auth.loginError}
          </p>
        )}
        <button type="submit" className="btnDark loginSubmit">
          {t.login}
        </button>
        <button type="button" className="loginBack" onClick={onClose}>
          {t.backToSite}
        </button>
      </form>
    </div>
  );
}
