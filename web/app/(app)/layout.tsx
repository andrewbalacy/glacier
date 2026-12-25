import "./workspace.css";
import { AppShell } from "@/components/terminal/app-shell";

export default function AppGroupLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
