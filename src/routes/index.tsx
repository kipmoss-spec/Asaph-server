import { createFileRoute } from "@tanstack/react-router";
import { ServerApp } from "../components/server-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="min-h-dvh bg-bg text-fg">
      <div className="mx-auto min-h-dvh w-full max-w-2xl">
        <ServerApp />
      </div>
    </main>
  );
}
