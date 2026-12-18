"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function GoogleSignIn() {
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const error = params.get("error");

  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="rounded-xl bg-destructive/15 p-3 text-sm text-destructive">
          {error.toLowerCase().includes("forbidden") || error.includes("non autoris")
            ? "Cette adresse e-mail n'est pas autorisée."
            : "La connexion a échoué. Réessaie."}
        </p>
      ) : null}
      <Button
        size="xl"
        className="w-full"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          await authClient.signIn.social({ provider: "google", callbackURL: "/", errorCallbackURL: "/login" });
          setPending(false);
        }}
      >
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
          <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8h-4v3.1A12 12 0 0 0 12 24Z" />
          <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
          <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8Z" />
        </svg>
        Continuer avec Google
      </Button>
    </div>
  );
}
