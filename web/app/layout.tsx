import type { Metadata } from 'next';
import { Fraunces, Source_Sans_3 } from 'next/font/google';
import Link from 'next/link';
import './globals.css';

const sans = Source_Sans_3({
  subsets: ['latin'],
  variable: '--font-sans',
});

const serif = Fraunces({
  subsets: ['latin'],
  variable: '--font-serif',
  weight: ['500', '600'],
});

export const metadata: Metadata = {
  title: 'Mini Morning Brief',
  description: 'A fact-only morning brief for a personal stock watchlist.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${sans.className} ${serif.variable} antialiased`}>
        <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 pb-10 pt-4 sm:px-6">
          <header className="mb-6 flex flex-col gap-3 rounded-2xl bg-navy px-4 py-3 text-white shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <Link href="/" className="min-w-0">
              <p className={`${serif.className} text-xl leading-tight sm:text-2xl`}>Mini Morning Brief</p>
              <p className="text-xs text-white/70 sm:text-sm">Facts from the last close. No advice.</p>
            </Link>
            <nav className="flex shrink-0 gap-2 text-sm">
              <Link
                href="/"
                className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20"
              >
                Brief
              </Link>
              <Link
                href="/watchlist"
                className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20"
              >
                Watchlist
              </Link>
            </nav>
          </header>
          <main className="flex-1">{children}</main>
        </div>
      </body>
    </html>
  );
}
