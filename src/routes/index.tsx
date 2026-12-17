import { createFileRoute } from "@tanstack/react-router";
import { RedirectToSignIn, SignedIn, SignedOut } from "@/lib/auth/gates";
import { ServerApp } from "../components/server-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <>
      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
      <SignedIn>
        <main className="flex-1 bg-bg text-fg">
          <div className="mx-auto w-full max-w-2xl">
            <ServerApp />
          </div>
        </main>
      </SignedIn>
    </>
  );
}
