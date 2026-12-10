import {
  Libre_Franklin,
  Noto_Sans_Bengali,
  Noto_Serif_Bengali,
  Source_Serif_4,
} from 'next/font/google';

const display = Source_Serif_4({
  subsets: ['latin'],
  axes: ['opsz'],
  variable: '--font-source-serif',
  display: 'swap',
});
const text = Libre_Franklin({ subsets: ['latin'], variable: '--font-franklin', display: 'swap' });
const bnText = Noto_Sans_Bengali({
  subsets: ['bengali'],
  variable: '--font-bn-sans',
  display: 'swap',
  preload: false,
});
const bnDisplay = Noto_Serif_Bengali({
  subsets: ['bengali'],
  variable: '--font-bn-serif',
  display: 'swap',
  preload: false,
});

export const fontVariables = [display, text, bnText, bnDisplay].map((f) => f.variable).join(' ');
