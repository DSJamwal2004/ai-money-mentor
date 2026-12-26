"use client";
import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="panel mx-auto mt-10 max-w-lg p-8 text-center">
      <h1>This page could not load</h1>
      <p className="mt-2 text-muted">Your data is safe. The connection to the server failed or took too long.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
