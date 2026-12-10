import { Closing } from './closing';
import { Faq } from './faq';
import { Hero } from './hero';
import { LandingNav } from './landing-nav';
import { Matching } from './matching';
import { PrivatePlaces } from './private-places';
import { Safety } from './safety';
import { Sessions } from './sessions';
import { Statement } from './statement';

export function LandingPage() {
  return (
    <>
      {/* type software · deal: hero triptych, palette olive-on-bone, pairing source-serif, nav-centre,
          close-type, footer-columns, rhythm space, buttons solid, mark initial, moment word-highlight */}
      <LandingNav />
      <main id="top">
        <Hero />
        <Matching />
        <Sessions />
        <PrivatePlaces />
        <Faq />
        <Statement />
        <Safety />
      </main>
      <Closing />
    </>
  );
}
