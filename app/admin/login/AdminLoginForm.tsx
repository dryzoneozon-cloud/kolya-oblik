"use client";

import { useActionState } from "react";
import { adminLogin } from "../actions";

export default function AdminLoginForm() {
  const [error, action, pending] = useActionState(adminLogin, "");
  const input = "h-14 rounded-lg border border-line bg-surface px-4 text-lg";
  return (
    <form action={action} className="mt-8 flex flex-col gap-3">
      <label htmlFor="login" className="text-sm font-medium text-muted">Логін</label>
      <input id="login" name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus required className={input} />
      <label htmlFor="password" className="mt-2 text-sm font-medium text-muted">Пароль</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        aria-describedby={error ? "login-error" : undefined}
        aria-invalid={!!error}
        className={input}
      />
      {error && (
        <p id="login-error" role="alert" className="text-sm text-expense">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="mt-2 h-14 rounded-lg bg-accent text-lg font-semibold text-on-accent disabled:opacity-60">
        {pending ? "Перевіряю…" : "Увійти"}
      </button>
    </form>
  );
}
