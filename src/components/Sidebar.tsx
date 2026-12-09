import { useEffect, useState, type ComponentType, type MouseEvent } from 'react';
import {
  Briefcase,
  Home,
  Info,
  Mail,
  Menu,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SectionConfig, SectionId } from '@/types/portfolio';

interface SidebarProps {
  sections: SectionConfig[];
}

const SECTION_ICONS: Record<SectionId, ComponentType<{ className?: string }>> = {
  home: Home,
  about: User,
  info: Info,
  style: Palette,
  works: Briefcase,
  contact: Mail,
  comments: MessageSquare,
};

export default function Sidebar({ sections }: SidebarProps) {
  const visibleSections = sections.filter((s) => s.enabled);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeId, setActiveId] = useState<SectionId>(
    visibleSections[0]?.id ?? 'home',
  );

  // Track currently visible section on scroll (horizontal on desktop, vertical on mobile)
  useEffect(() => {
    const ids = visibleSections.map((s) => s.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const mq = window.matchMedia('(min-width: 768px)');
    let observer: IntersectionObserver | null = null;

    const setupObserver = () => {
      observer?.disconnect();
      const isDesktop = mq.matches;
      const scrollRoot = isDesktop
        ? document.getElementById('scroll-container')
        : null;

      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

          if (visible[0]?.target.id) {
            setActiveId(visible[0].target.id as SectionId);
          }
        },
        {
          root: scrollRoot,
          rootMargin: isDesktop ? '0px -20% 0px -20%' : '-20% 0px -60% 0px',
          threshold: [0.1, 0.25, 0.5, 0.75],
        },
      );

      elements.forEach((el) => observer?.observe(el));
    };

    setupObserver();
    mq.addEventListener('change', setupObserver);

    return () => {
      observer?.disconnect();
      mq.removeEventListener('change', setupObserver);
    };
  }, [sections]);

  const scrollToSection = (e: MouseEvent<HTMLAnchorElement>, id: SectionId) => {
    e.preventDefault();
    setActiveId(id);
    setMobileOpen(false);
    window.dispatchEvent(new CustomEvent('portfolio:scroll-to', { detail: { id } }));
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          <Menu className="size-5" />
        </button>
        <a
          href="#home"
          onClick={(e) => scrollToSection(e, 'home')}
          className="text-sm font-semibold tracking-tight text-foreground"
        >
          My Portfolio
        </a>
      </header>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/30 md:hidden"
        />
      )}

      {/* Sidebar (mobile drawer + desktop collapsible rail) */}
      <aside
        aria-label="Sidebar navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-sidebar transition-all duration-200 md:sticky md:top-0 md:z-auto md:h-screen md:shrink-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
          collapsed ? 'w-60 md:w-16' : 'w-60',
        )}
      >
        {/* Sidebar header */}
        <div
          className={cn(
            'flex h-14 items-center border-b border-border px-3',
            collapsed ? 'justify-between md:justify-center' : 'justify-between',
          )}
        >
          <a
            href="#home"
            onClick={(e) => scrollToSection(e, 'home')}
            className={cn(
              'truncate text-sm font-semibold tracking-tight text-foreground',
              collapsed && 'md:hidden',
            )}
          >
            My Portfolio
          </a>

          {/* Desktop collapse toggle */}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground md:inline-flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>

          {/* Mobile close button */}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground md:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Anchor navigation links */}
        <nav aria-label="Section navigation" className="flex flex-1 flex-col gap-1 p-2">
          {visibleSections.map((section) => {
            const Icon = SECTION_ICONS[section.id];
            const active = activeId === section.id;

            return (
              <a
                key={section.id}
                href={`#${section.id}`}
                onClick={(e) => scrollToSection(e, section.id)}
                aria-current={active ? 'location' : undefined}
                title={collapsed ? section.label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  collapsed && 'md:justify-center md:px-0',
                  active
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className={cn('truncate', collapsed && 'md:hidden')}>
                  {section.label}
                </span>
              </a>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
