import { Inter, Poppins, Playfair_Display } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/lib/theme/theme-provider";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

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
    <html
      lang="id"
      className={`h-full ${inter.variable} ${poppins.variable} ${playfair.variable}`}
    >
      <body className="h-full bg-[var(--pk-background)] text-[var(--pk-text)] antialiased font-sans">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
