import React, { Suspense, lazy, useEffect } from 'react';
import { Site } from './Site';
import { openContactSheet } from './ContactSheet';
import { trackUtmParams } from '../UI/trackUtm';
import { applySeoToDocument, type SeoRouteKey } from '../../seo';
import { findProject } from '../../data/portfolio';
import { ProjectsIndex, ProjectDetail, ProjectNotFound } from './Projects';
import { NotFound } from './NotFound';
import './website.css';
import './navigation.css';
import './hero.css';
import './interactions.css';
import './brand.css';
import './footer.css';
import './contact.css';
import './contactArt.css';
import './built.css';
import './projects.css';
import './brandBoard.css';
import './serviceVisual.css';
import './serviceStage.css';
import './process.css';
import './builtMarquee.css';

const ServiceDetail = lazy(() => import('./ServicePages').then(module => ({ default: module.ServiceDetail })));
const FaqPage = lazy(() => import('./ServicePages').then(module => ({ default: module.FaqPage })));
const SERVICE_ROUTES: Record<string, SeoRouteKey> = {
  '/services/business-websites': 'service-business-websites',
  '/services/website-redesign': 'service-website-redesign',
  '/services/booking-systems': 'service-booking-systems',
  '/services/ai-lead-assistants': 'service-ai-lead-assistants',
};

export default function ArdenoWebsite({ pathname = window.location.pathname }: { pathname?: string }) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const isProjects = path === '/projects';
  const isProjectDetail = path.startsWith('/projects/');
  const serviceRoute = SERVICE_ROUTES[path];
  const isFaq = path === '/faq';
  const isHome = path === '/';
  const missing = !isHome && !isProjects && !isProjectDetail && !serviceRoute && !isFaq;
  const project = isProjectDetail ? findProject(path.slice('/projects/'.length)) : undefined;
  // Most callers pass this straight to onClick, so only strings count as an email or a message starter to prefill.
  // Every contact button pulls down the Let's talk sheet from the header (there is no contact page).
  const openContact = (email?: unknown, message?: unknown) => openContactSheet(typeof email === 'string' ? email : undefined, typeof message === 'string' ? message : undefined);

  useEffect(() => {
    trackUtmParams();
    const url = new URL(window.location.href);
    if (url.searchParams.has('design_lab') || url.searchParams.has('direction')) {
      url.searchParams.delete('design_lab'); url.searchParams.delete('direction');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
    if (window.location.hash) {
      window.requestAnimationFrame(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView());
    }
  }, []);

  useEffect(() => {
    applySeoToDocument((serviceRoute ?? (isFaq ? 'faq' : isProjects || isProjectDetail ? project ? `project-${project.id}` : 'projects' : 'home')) as SeoRouteKey);
    if (missing) {
      document.title = 'Page not found | Ardeno Studio';
      document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, follow');
      document.querySelector('link[rel="canonical"]')?.remove();
    }
    if (isProjectDetail && !project) {
      document.title = 'Project not found | Ardeno Studio';
      document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, follow');
    }
  }, [path]);

  return <div className="ardeno-site"><div key={path}>
    {isProjects ? <ProjectsIndex onContact={openContact} /> : isProjectDetail ? project ? <ProjectDetail project={project} onContact={openContact} /> : <ProjectNotFound onContact={openContact} /> : serviceRoute || isFaq ? <Suspense fallback={<div className="min-h-dvh bg-[#f4f4f2]" aria-label="Loading" />}>{isFaq ? <FaqPage onContact={openContact} /> : <ServiceDetail key={path} path={path} onContact={openContact} />}</Suspense> : missing ? <NotFound onContact={openContact} /> : <Site onContact={openContact} />}
  </div></div>;
}
