import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { isDevBypassEnabled } from "@/lib/allowlist";
import { isGoogleConfigured } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { GoogleSignIn } from "./google-sign-in";

export const metadata = { title: "Connexion" };

export default function LoginPage() {
  const devBypass = isDevBypassEnabled();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-6">
      <div className="text-center">
        <p className="text-5xl" aria-hidden>
          🏋️
        </p>
        <h1 className="mt-3 text-3xl font-extrabold">Mugitu</h1>
        <p className="mt-2 text-muted-foreground">Renfo, mobilité et course : ta semaine d&apos;entraînement guidée.</p>
      </div>

      {isGoogleConfigured ? (
        <Suspense>
          <GoogleSignIn />
        </Suspense>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Connexion Google non configurée : renseigne <code>GOOGLE_CLIENT_ID</code> et <code>GOOGLE_CLIENT_SECRET</code>.
        </p>
      )}

      {devBypass ? (
        <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "touch" }), "w-full")}>
          Continuer en mode développement
        </Link>
      ) : null}
    </main>
  );
}
