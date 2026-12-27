import AuthForm from "@/components/AuthForm";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const q = await searchParams;
  return <AuthForm mode="login" next={q.next} linkError={!!q.error} />;
}
