import { Anek_Bangla, Atma, Gluten, Mona_Sans } from 'next/font/google';

const sans = Mona_Sans({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-mona',
  display: 'swap',
});
const hand = Gluten({ subsets: ['latin'], variable: '--font-gluten', display: 'swap' });
const bnSans = Anek_Bangla({
  subsets: ['bengali'],
  axes: ['wdth'],
  variable: '--font-anek',
  display: 'swap',
  preload: false,
});
const bnHand = Atma({
  subsets: ['bengali'],
  weight: ['500', '600'],
  variable: '--font-atma',
  display: 'swap',
  preload: false,
});

export const fontVariables = [sans, hand, bnSans, bnHand].map((f) => f.variable).join(' ');
