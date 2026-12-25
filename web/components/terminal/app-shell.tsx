import { getIngestionHealth } from "@/lib/api-client";
import { MarketingNav } from "@/components/marketing/marketing-nav";
import { Clocks } from "@/components/terminal/clocks";
import { ConnectionIndicator } from "@/components/terminal/connection-indicator";
import { Footer } from "@/components/terminal/footer";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const health = await getIngestionHealth().catch(() => null);

  return (
    <div className="gl-app flex min-h-full flex-1 flex-col">
      <MarketingNav>
        <div className="gl-telemetry">
          <ConnectionIndicator health={health} />
          <Clocks />
        </div>
      </MarketingNav>

      <main className="w-full flex-1 px-4 py-6 sm:px-6 md:py-8 lg:px-[var(--terminal-gutter)]">
        {children}
      </main>

      <Footer />
    </div>
  );
}
