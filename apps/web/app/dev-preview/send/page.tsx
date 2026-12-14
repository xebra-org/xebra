import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Preview } from "./preview";

/**
 * Development only: the send screen's review, on-the-way and done states with example figures,
 * so they can be checked against the mockup without a wallet. Not served in production.
 */
export const metadata = { robots: { index: false, follow: false } };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}
