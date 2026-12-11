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
      <LandingNav />
      <main id="top" tabIndex={-1} className="outline-none">
        <Hero />
        <Matching />
        <Sessions />
        <PrivatePlaces />
        <Statement />
        <Safety />
        <Faq />
      </main>
      <Closing />
    </>
  );
}
