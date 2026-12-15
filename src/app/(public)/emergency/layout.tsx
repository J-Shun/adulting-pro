import type { Metadata } from "next";

import { StaticSiteHeader } from "@/components/app-shell/site-header";
import { SafetyNotice } from "@/features/emergency/components/safety-notice";

// The handbooks are fully static: the same HTML for everyone, built once,
// and later saved to the device for offline reading. The build fails if
// anything below starts to depend on the request (a cookie, the time).
export const ensureStatic = "navigation";

export const metadata: Metadata = {
  // Mobile browsers would turn 110 and 119 into call links (UI spec 4.4).
  formatDetection: { telephone: false },
};

export default function EmergencyLayout({
  children,
}: LayoutProps<"/emergency">) {
  return (
    <>
      <StaticSiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-6 md:px-6 md:py-10">
        <SafetyNotice />
        {children}
      </main>
    </>
  );
}
