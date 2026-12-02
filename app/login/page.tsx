import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isAuthed()) redirect("/");
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center px-6 pb-[env(safe-area-inset-bottom)]">
      <h1 className="text-3xl font-semibold tracking-tight">Облік</h1>
      <p className="mt-1 text-muted">Введіть PIN, щоб відкрити записи.</p>
      <LoginForm />
    </main>
  );
}
