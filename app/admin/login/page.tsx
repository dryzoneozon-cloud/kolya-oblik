import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import AdminLoginForm from "./AdminLoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Облік — адміністратор" };

export default async function AdminLoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Облік</h1>
      <p className="mt-1 text-muted">Вхід для адміністратора.</p>
      <AdminLoginForm />
    </main>
  );
}
