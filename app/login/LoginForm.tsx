"use client";

import { useActionState } from "react";
import { login } from "../actions";

export default function LoginForm() {
  const [error, action, pending] = useActionState(login, "");
  return (
    <form action={action} className="mt-8 flex flex-col gap-3">
      <label htmlFor="pin" className="text-sm font-medium text-muted">
        PIN
      </label>
      <input
        id="pin"
        name="pin"
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="current-password"
        autoFocus
        required
        aria-describedby={error ? "pin-error" : undefined}
        aria-invalid={!!error}
        className="h-14 rounded-lg border border-line bg-surface px-4 text-2xl tracking-[0.4em] tabular-nums"
      />
      {error && (
        <p id="pin-error" role="alert" className="text-sm text-expense">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="mt-2 h-14 rounded-lg bg-accent text-lg font-semibold text-on-accent disabled:opacity-60">
        {pending ? "Перевіряю…" : "Увійти"}
      </button>
    </form>
  );
}
