import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold">Introuvable</h1>
      <p className="text-muted-foreground">Cette page ou cette séance n&apos;existe pas.</p>
      <Link href="/" className={buttonVariants({ size: "touch" })}>
        Retour à l&apos;accueil
      </Link>
    </main>
  );
}
