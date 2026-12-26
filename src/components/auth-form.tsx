"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiFailure } from "@/lib/api-client";
import { Button, TextField } from "./ui";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [d, setD] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const field = (k: keyof typeof d) => ({ value: d[k], onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }), error: errors[k] });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setProblem("");
    setBusy(true);
    try {
      await api(`auth/${mode}`, "POST", signup ? { ...d, email: d.email.trim() } : { email: d.email, password: d.password });
      window.location.assign("/dashboard"); // a full load, so nothing from an earlier account stays in memory
    } catch (err) {
      const f = err as ApiFailure;
      if (Object.keys(f.fields ?? {}).length) setErrors(f.fields);
      else setProblem(f.message);
      setBusy(false);
    }
  }
  return (
    <>
      <h1>{signup ? "Create your account" : "Sign in"}</h1>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        {signup && <TextField label="First name" autoComplete="given-name" autoFocus maxLength={60} {...field("name")} />}
        <TextField label="Email" type="email" autoComplete="email" autoFocus={!signup} {...field("email")} />
        <div>
          <TextField label="Password" type={show ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} hint={signup ? "At least 10 characters. A few random words work well." : undefined} {...field("password")} />
          <label className="mt-2 inline-flex min-h-8 items-center gap-2 text-muted"><input type="checkbox" className="size-4 accent-brand" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
        </div>
        {problem && <p role="alert" className="rounded-[10px] bg-bad-tint px-4 py-3 text-bad">{problem}</p>}
        <Button type="submit" busy={busy} className="w-full">{signup ? "Create account" : "Sign in"}</Button>
      </form>
      {signup && <p className="mt-4 text-muted">There is no password reset by email yet, so keep your password in a password manager. We never ask for bank logins, card numbers or OTPs.</p>}
      <p className="mt-6 border-t pt-5">{signup ? "Already have an account?" : "New here?"} <Link href={signup ? "/login" : "/signup"} className="font-semibold text-brand underline underline-offset-4">{signup ? "Sign in" : "Create an account"}</Link></p>
    </>
  );
}
