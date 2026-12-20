import "./globals.css";
export const metadata = {
  title: "ContraLens — Forensic Contradiction Intelligence",
  description:
    "Compare statements, trace conflicting claims and review the original evidence.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
