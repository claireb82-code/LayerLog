import { Nav } from "@/components/Nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-4xl px-4 pb-28 pt-4 md:pb-10 md:pt-6">{children}</main>
    </>
  );
}
