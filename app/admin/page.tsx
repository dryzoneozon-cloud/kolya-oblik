import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import AdminForm from "./AdminForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Облік — адміністратор" };

/** Сторінка адміністратора: лише форма. Жодних даних з бази сюди не передається. */
export default async function AdminPage() {
  if (!(await isAdmin())) redirect("/admin/login");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(new Date());
  return <AdminForm today={today} />;
}
