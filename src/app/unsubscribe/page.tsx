import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { UNSUBSCRIBE_HANDOFF_COOKIE, readUnsubscribeHandoff } from "@/lib/subscribe/unsubscribe-handoff";
import { TerminalPage } from "@/components/TerminalPage";
import { inspectUnsubscribeRequest } from "@/lib/subscribe/unsubscribe";
import { UnsubscribeApp } from "./UnsubscribeApp";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function UnsubscribeLoader({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const query = await searchParams;
  // Token expiry uses the current time, which must wait until a real request.
  await connection();
  // The proxy moved n/e/t/s from the email link into an HttpOnly cookie.
  const handoff = readUnsubscribeHandoff((await cookies()).get(UNSUBSCRIBE_HANDOFF_COOKIE)?.value);
  const initial = inspectUnsubscribeRequest(query.e || query.t ? query : { ...query, ...handoff });
  return <UnsubscribeApp initial={initial} />;
}

/** Email links land here. A GET only validates the token; nothing is unsubscribed until Confirm. */
export default function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <TerminalPage title="Unsubscribe" back={false}>
      <Suspense fallback={<p>Checking this link…</p>}>
        <UnsubscribeLoader searchParams={searchParams} />
      </Suspense>
    </TerminalPage>
  );
}
