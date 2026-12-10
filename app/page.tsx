import { redirect } from "next/navigation";
import App from "@/components/App";
import { isAuthed } from "@/lib/auth";
import { listDays } from "@/lib/days";
import { listOps } from "@/lib/cardops";

export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isAuthed())) redirect("/login");
  const [days, ops] = await Promise.all([listDays(), listOps()]);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(new Date());
  return <App initialDays={days} initialOps={ops} serverToday={today} />;
}
