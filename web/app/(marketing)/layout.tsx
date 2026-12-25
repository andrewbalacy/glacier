import { MarketingNav } from "@/components/marketing/marketing-nav";
import { Footer } from "@/components/terminal/footer";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="gl-home flex min-h-full flex-1 flex-col">
      <MarketingNav />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
