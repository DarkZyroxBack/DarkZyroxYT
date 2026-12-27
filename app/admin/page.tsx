import { notFound } from "next/navigation";
import { serverDb } from "@/lib/server";
import Admin from "@/components/admin/Admin";

export default async function Page() {
  const { data } = await (await serverDb()).rpc("is_owner");
  if (data !== true) notFound();
  return <Admin />;
}
