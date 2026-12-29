import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "School Games",
  description: "Simple games for school breaks and classroom fun.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
