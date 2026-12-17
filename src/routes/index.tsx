import { createFileRoute } from "@tanstack/react-router";
import { RedirectToSignIn, SignedIn } from "@/lib/auth/gates";
import { ServerApp } from "../components/server-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <>
      <RedirectToSignIn />
      <SignedIn>
        <main className="min-h-dvh bg-bg text-fg">
          <div className="mx-auto min-h-dvh w-full max-w-2xl">
            <ServerApp />
          </div>
        </main>
      </SignedIn>
    </>
  );
}
