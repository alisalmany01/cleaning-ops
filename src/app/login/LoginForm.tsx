"use client";
import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="grid gap-4">
      <label className="label">Email<input className="input" name="email" type="email" autoComplete="email" required /></label>
      <label className="label">Password<input className="input" name="password" type="password" autoComplete="current-password" required /></label>
      {state?.error && <p className="text-sm text-bad" role="alert">{state.error}</p>}
      <button className="btn-pri" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
