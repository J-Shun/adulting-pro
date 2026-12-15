import { AppNav } from "@/components/app-shell/app-nav";
import { SiteFooter } from "@/components/app-shell/site-footer";
import { DigestFailureBanner } from "@/features/account/components/digest-failure-banner";

import { Providers } from "./providers";

// Shared frame of the signed-in pages. The (app) folder groups them without
// adding to the URL. It reads no session: each page checks its own, behind
// its own Suspense boundary, so this frame stays in the static shell. The
// digest failure notice asks the API for itself, in the browser.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Providers>
      <div className="flex flex-1 flex-col md:flex-row">
        <AppNav />
        {/* Bottom padding keeps content clear of the fixed mobile tabs. */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
          <DigestFailureBanner />
          {children}
          <SiteFooter />
        </div>
      </div>
    </Providers>
  );
}
