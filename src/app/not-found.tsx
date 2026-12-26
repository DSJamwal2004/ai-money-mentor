import Link from "next/link";
import { Logo } from "@/components/bits";
import { buttonClass } from "@/components/button-class";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <div className="mb-10 flex justify-center"><Logo /></div>
      <h1>There is no page here</h1>
      <p className="mt-2 text-muted">The link may be old, or the address may have a typo.</p>
      <Link href="/" className={buttonClass("primary", "mt-6")}>Go to the start</Link>
    </main>
  );
}
