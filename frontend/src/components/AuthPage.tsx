import { Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { login, register } from "../services/auth";
import type { AuthSession } from "../types";

interface AuthPageProps {
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [prn, setPrn] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [usePrnPassword, setUsePrnPassword] = useState(true);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (mode === "register" && !usePrnPassword && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const session = mode === "login"
        ? await login(prn, password)
        : await register({
            fullName,
            prn,
            password: usePrnPassword ? undefined : password,
          });
      onAuthenticated(session);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to continue.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-mark">CS</span>
          <div>
            <p>Campus Support</p>
            <span>College complaint portal</span>
          </div>
        </div>
        <div className="auth-tabs" role="tablist" aria-label="Student account options">
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "auth-tab-active" : ""} onClick={() => { setMode("login"); setError(""); }}>
            <LogIn size={16} /> Student Login
          </button>
          <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "auth-tab-active" : ""} onClick={() => { setMode("register"); setError(""); }}>
            <UserPlus size={16} /> Sign Up
          </button>
        </div>
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          {mode === "register" && (
            <>
              <label>Full Name<input required maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
            </>
          )}
          <label>PRN Number<input required maxLength={40} value={prn} onChange={(event) => setPrn(event.target.value.toUpperCase())} placeholder="Example: CMP2026001" /></label>
          {mode === "login" || !usePrnPassword ? (
            <label>Password
              <span className="password-field">
                <input required minLength={mode === "register" ? 6 : 1} type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
                <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </span>
            </label>
          ) : null}
          {mode === "register" && (
            <>
              <label className="auth-checkbox"><input type="checkbox" checked={usePrnPassword} onChange={(event) => setUsePrnPassword(event.target.checked)} />Use PRN number as my initial password</label>
              {!usePrnPassword && (
                <label>Confirm Password
                  <span className="password-field">
                    <input required minLength={6} type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" />
                    <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                  </span>
                </label>
              )}
            </>
          )}
          {mode === "login" && <p className="auth-helper">First-time student? Use your PRN number as your password, or register below.</p>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={submitting}>{submitting ? "Please wait..." : mode === "login" ? "Sign In" : "Create Student Account"}</button>
        </form>
        <div className="auth-admin-row">
          <span>College administrator?</span>
          <a href="/admin">Admin Login</a>
        </div>
      </section>
    </main>
  );
}
