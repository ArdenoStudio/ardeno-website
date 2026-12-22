import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Footer, SiteHeader } from './Site';
import { useSiteInteractions } from './interactions';

// Any address the site does not have. Cloudflare serves it with a real 404 status from dist/404.html.
export function NotFound({ onContact }: { onContact: () => void }) {
  useSiteInteractions();
  return <div className="site-shell portfolio-shell" id="top">
    <a className="site-skip-link" href="#page-content">Skip to content</a>
    <SiteHeader onContact={onContact} />
    <main id="page-content" tabIndex={-1} className="portfolio-not-found">
      <span className="portfolio-eyebrow">404 · Page not found</span>
      <h1 tabIndex={-1}>A little off course.</h1>
      <p>This address doesn’t lead anywhere. The homepage and the work are both still here.</p>
      <div className="not-found-links"><a className="site-button" href="/">Back to the homepage<ArrowUpRight size={18} aria-hidden="true" /></a><a className="text-button" href="/projects"><span className="ul">See the work</span><ArrowUpRight size={17} aria-hidden="true" /></a></div>
    </main>
    <Footer />
  </div>;
}
