import { SiteFooter } from "@/components/app-shell/site-footer";

// Shared frame of the pages anyone can read. The (public) folder groups them
// without adding to the URL.
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      {children}
      <SiteFooter />
    </>
  );
}
