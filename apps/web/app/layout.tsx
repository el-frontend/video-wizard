import { Toaster } from '@workspace/ui/components/sonner';
import '@workspace/ui/styles/globals.css';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { ThemeProvider } from '@/components/providers/theme-provider';
import './studio.css';
import './cabina.css';
import './cabina-controls.css';

const sans = localFont({
  src: '../public/cabina/fonts/instrument-sans.woff2',
  variable: '--cb-sans',
  weight: '400 700',
  display: 'swap',
});
const display = localFont({
  src: '../public/cabina/fonts/barlow-condensed-extrabold.woff2',
  variable: '--cb-display',
  weight: '800',
  display: 'swap',
});
const serif = localFont({
  src: '../public/cabina/fonts/instrument-serif.woff2',
  variable: '--cb-serif',
  weight: '400',
  display: 'swap',
  preload: false,
});

export const metadata: Metadata = {
  title: 'Cabina · Video Wizard',
  description: 'Un estudio de vídeo para conversar, escribir un guion, montar escenas y exportar.',
  icons: { icon: '/cabina/marca.svg' },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es"
      className={`cabina ${sans.variable} ${display.variable} ${serif.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <ThemeProvider attribute="class" forcedTheme="light" enableSystem={false}>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
