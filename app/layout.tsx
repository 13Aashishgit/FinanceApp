import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Personal Finance",
  description: "A personal ledger for spending, goals, and net worth.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <nav className="top-nav" aria-label="Primary">
          <Link href="/">Ledger</Link>
          <Link href="/import">Import CSV</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
