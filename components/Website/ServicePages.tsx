import React, { useRef } from 'react';
import './servicePages.css';
import * as Accordion from '@radix-ui/react-accordion';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Plus } from 'lucide-react';
import servicePages from '../../service-pages.json';
import seoConfig from '../../seo-routes.json';
import { Contact, Footer, SectionLabel, SiteHeader, services } from './Site';
import { ServiceStage } from './ServiceStage';
import { useProcessFill } from './processFill';
import { useSiteInteractions } from './interactions';

// The four service pages (/services/...) and the FAQ (/faq), in the Signal design. The words are the ones the static pages have always
// carried (service-pages.json and seo-routes.json), so search engines, visitors without JavaScript and everyone else read the same thing.
// A service page is: the question it answers, the thinking/making stage for that one service, who it suits and what you get, the longer
// answers, the process, its questions and the next service. Loaded on demand from ArdenoWebsite.tsx. Styles: servicePages.css.

type PageProps = { onContact: (email?: string, message?: string) => void };
type ServicePage = (typeof servicePages.pages)['service-booking-systems'];
const PAGES = Object.values(servicePages.pages) as ServicePage[];

// The first sentence of the message when someone starts from a service page.
const STARTERS: Record<string, string> = {
  '/services/business-websites': 'I’d like a new website. ',
  '/services/website-redesign': 'I’d like to redesign my website. ',
  '/services/booking-systems': 'I’d like a booking or ordering system. ',
  '/services/ai-lead-assistants': 'I’d like an AI assistant for my website. ',
};

function Questions({ items }: { items: { question: string; answer: string }[] }) {
  return <Accordion.Root type="single" collapsible className="faq-list">{items.map(item => <Accordion.Item className="faq-item" key={item.question} value={item.question}>
    <Accordion.Header><Accordion.Trigger className="faq-trigger"><span className="faq-question">{item.question}</span><Plus size={19} aria-hidden="true" /></Accordion.Trigger></Accordion.Header>
    <Accordion.Content className="faq-answer"><p>{item.answer}</p></Accordion.Content>
  </Accordion.Item>)}</Accordion.Root>;
}

export function ServiceDetail({ path, onContact }: PageProps & { path: string }) {
  useSiteInteractions();
  const processRef = useRef<HTMLOListElement>(null);
  useProcessFill(processRef);
  const index = services.findIndex(service => service.path === path);
  const service = services[index];
  const page = PAGES.find(item => item.path === path);
  if (!service || !page) return null;
  const next = services[(index + 1) % services.length];
  const ask = () => onContact(undefined, STARTERS[path]);

  return <div className="site-shell portfolio-shell service-page" id="top">
    <a className="site-skip-link" href="#page-content">Skip to this service</a>
    <SiteHeader onContact={ask} />
    <main id="page-content" tabIndex={-1}>
      <section className="project-case-hero service-hero" aria-labelledby="service-title">
        <div className="project-case-top"><a href="/#services" className="portfolio-back"><ArrowLeft size={16} aria-hidden="true" /><span className="ul">All services</span></a><span className="portfolio-eyebrow tabular-nums">{String(index + 1).padStart(2, '0')} / {String(services.length).padStart(2, '0')}</span></div>
        <p className="service-kicker"><span className="case-status-dot" aria-hidden="true" />{service.short}</p>
        <h1 id="service-title" tabIndex={-1}>{page.title.replace(/\.$/, '')}<span className="project-title-period" aria-hidden="true">.</span></h1>
        <div className="service-hero-bottom"><p>{page.intro}</p><button type="button" className="site-button" onClick={ask}>Discuss this service <ArrowUpRight size={18} aria-hidden="true" /></button></div>
      </section>
      <section className="service-stage-wrap" aria-label="From the plan to the finished thing"><ServiceStage services={[service]} onContact={ask} /></section>
      <section className="service-fit" aria-label="Who it suits and what you get">
        <p className="service-summary">{page.summary}</p>
        <div className="service-fit-columns">
          <div><h2>A good fit for</h2><ul>{page.idealFor.map(item => <li key={item}>{item}</li>)}</ul></div>
          <div><h2>What you get</h2><ul className="is-checks">{page.outcomes.map(item => <li key={item}><Check size={17} aria-hidden="true" />{item}</li>)}</ul></div>
        </div>
      </section>
      <section className="project-story service-story" aria-label="In more detail">
        <div className="project-story-aside"><span className="portfolio-eyebrow">In more detail</span><h2>Worth<br />knowing.</h2></div>
        <div className="project-story-chapters">{page.sections.map((section, i) => <article className="project-chapter" key={section.title}>
          <span className="chapter-number tabular-nums" aria-hidden="true">0{i + 1}</span>
          <div><h3>{section.title}</h3>{section.body.map(paragraph => <p key={paragraph}>{paragraph}</p>)}<ul className="service-points">{section.bullets.map(bullet => <li key={bullet}>{bullet}</li>)}</ul></div>
        </article>)}</div>
      </section>
      <section className="site-section service-process" aria-labelledby="service-process-title">
        <SectionLabel number="01">How it goes</SectionLabel>
        <h2 id="service-process-title" className="service-process-title">From first call<br /><span>to handover.</span></h2>
        <ol className="process-grid" ref={processRef}>{page.process.map((step, i) => <li className="process-step" key={step}><div className="step-top"><span className="tabular-nums">0{i + 1}</span>{i === page.process.length - 1 ? <Check size={22} aria-hidden="true" /> : <ArrowRight size={22} aria-hidden="true" />}</div><p>{step}</p></li>)}</ol>
      </section>
      <section className="site-section faq-section"><div><SectionLabel number="02">A few answers</SectionLabel><h2>Before we<br /><em>say hello.</em></h2><p>Something else on your mind?</p><a className="text-button" href="/faq"><span className="ul">All questions</span><ArrowUpRight size={17} aria-hidden="true" /></a></div><Questions items={page.faqs} /></section>
      <section className="project-next" aria-label="Next service"><div className="project-next-label"><span className="portfolio-eyebrow">Keep exploring</span><a href="/#services"><span className="ul">All services</span><ArrowUpRight size={16} aria-hidden="true" /></a></div><a className="project-next-link" href={next.path}><div><span className="project-next-category">Next service</span><h2>{next.short}</h2></div><span className="project-next-arrow"><ArrowRight size={44} aria-hidden="true" /></span></a></section>
      <Contact onContact={onContact} />
    </main>
    <Footer />
  </div>;
}

// The FAQ's groups, by question. Anything new in seo-routes.json that is not listed here lands in the first group.
const GROUPS: { title: string; lead: string; match: RegExp }[] = [
  { title: 'Working with us', lead: 'Price, time and who owns what.', match: /^(How much|How long|Who owns|Can Ardeno redesign)/ },
  { title: 'Booking systems', lead: 'What to plan, and what to automate.', match: /book|appointment/i },
  { title: 'Websites that sell', lead: 'Choosing an approach, and making it pay.', match: /./ },
];

const FAQ_GROUPS = GROUPS.map(group => ({ ...group, items: [] as { question: string; answer: string }[] }));
for (const item of seoConfig.faq) (FAQ_GROUPS.find(group => group.match.test(item.question)) ?? FAQ_GROUPS[0]).items.push(item);

export function FaqPage({ onContact }: PageProps) {
  useSiteInteractions();
  return <div className="site-shell portfolio-shell faq-page" id="top">
    <a className="site-skip-link" href="#page-content">Skip to the questions</a>
    <SiteHeader onContact={onContact} />
    <main id="page-content" tabIndex={-1}>
      <section className="portfolio-hero" aria-labelledby="faq-title">
        <div className="portfolio-label"><span className="portfolio-eyebrow">Questions</span><span className="portfolio-total tabular-nums">{seoConfig.faq.length} straight answers</span></div>
        <h1 id="faq-title" tabIndex={-1}>Good questions.<br /><span>Straight answers.</span></h1>
        <div className="portfolio-hero-bottom"><a href="/docs" className="portfolio-back"><span className="ul">Process, pricing and terms in the docs</span><ArrowUpRight size={16} aria-hidden="true" /></a><p>The things people ask before they start a project with us.</p></div>
      </section>
      {FAQ_GROUPS.map((group, i) => <section className="site-section faq-section" key={group.title} aria-labelledby={`faq-group-${i}`}><div><SectionLabel number={`0${i + 1}`}>{group.title}</SectionLabel><h2 id={`faq-group-${i}`}>{group.title}.</h2><p>{group.lead}</p></div><Questions items={group.items} /></section>)}
      <Contact onContact={onContact} />
    </main>
    <Footer />
  </div>;
}
