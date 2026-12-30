import "./globals.css";
import { ThemeProvider } from "@/lib/theme/theme-provider";

export const metadata = {
  title: "SIAKAD PKBM | Lentera Hasta Parama Widya",
  description: "Aplikasi E-Learning & SIAKAD PKBM Hasta Parama Widya",
  icons: {
    icon: "/images/logo-pkbm.webp",
    apple: "/images/logo-pkbm.webp",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="h-full">
      <body className="h-full bg-[var(--pk-background)] text-[var(--pk-text)] antialiased font-sans">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
