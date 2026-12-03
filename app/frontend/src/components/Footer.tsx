import { useLanguage } from '@/contexts/LanguageContext';
import { Link } from 'react-router-dom';
import AppLogo from '@/components/AppLogo';

export default function Footer() {
  const { language, isRTL } = useLanguage();
  const isAr = language === 'ar';

  // /privacy, /about, and /affiliate-disclosure have separate EN/AR routes
  // (e.g. /privacy/ar) rather than one URL that toggles by language
  // preference, so the link target itself depends on the current language -
  // not just the label.
  const links = [
    { label: isAr ? 'من نحن' : 'About', path: isAr ? '/about/ar' : '/about' },
    { label: isAr ? 'سياسة الخصوصية' : 'Privacy Policy', path: isAr ? '/privacy/ar' : '/privacy' },
    { label: isAr ? 'شروط الخدمة' : 'Terms of Service', path: '/terms' },
    { label: isAr ? 'سياسة الاسترداد' : 'Refund Policy', path: '/refund' },
    { label: isAr ? 'إفصاح الأفيليت' : 'Affiliate Disclosure', path: isAr ? '/affiliate-disclosure/ar' : '/affiliate-disclosure' },
    { label: isAr ? 'الدعم والتواصل' : 'Contact & Support', path: '/contact' },
    { label: isAr ? 'الأسعار' : 'Pricing', path: '/pricing' },
  ];

  return (
    <footer className="border-t border-border bg-card/50 mt-12" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Brand */}
          <div className="flex items-center gap-2">
            <AppLogo className="w-8 h-8" />
            <div className="flex flex-col">
              <span className="font-bold text-foreground">{isAr ? 'أمانة لايف' : 'AmanahLife'}</span>
              <span className="text-xs text-muted-foreground">{isAr ? 'رفيقك الذكي لحياة متوازنة' : 'Smart Life Companion'}</span>
            </div>
          </div>

          {/* Links */}
          <nav className="flex flex-wrap items-center justify-center gap-4">
            {links.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Social Icons */}
          <div className="flex items-center gap-3">
            <a
              href="https://www.facebook.com/1486322307890743/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center hover:border-primary transition-colors"
              aria-label="Facebook"
            >
              <svg className="w-4 h-4 text-muted-foreground" fill="currentColor" viewBox="0 0 24 24">
                <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.891h-2.33v6.987C18.343 21.128 22 16.991 22 12z" />
              </svg>
            </a>
            <a
              href="https://www.instagram.com/amanahlifeofficial/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center hover:border-primary transition-colors"
              aria-label="Instagram"
            >
              <svg className="w-4 h-4 text-muted-foreground" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
              </svg>
            </a>
            <a
              href="https://www.tiktok.com/@amanahlife"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center hover:border-primary transition-colors"
              aria-label="TikTok"
            >
              <svg aria-hidden="true" className="w-4 h-4 text-muted-foreground" fill="currentColor" viewBox="0 0 24 24">
                <path d="M14 2h3c.2 2 1.8 3.8 4 4v3a7.2 7.2 0 0 1-4-1.3V16a6 6 0 1 1-6-6h1v3h-1a3 3 0 1 0 3 3z" />
              </svg>
            </a>
            <a
              href="https://www.pinterest.com/amanahlife/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center hover:border-primary transition-colors"
              aria-label="Pinterest"
            >
              <svg aria-hidden="true" className="w-4 h-4 text-muted-foreground" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2a10 10 0 0 0-3.6 19.3c-.1-.9 0-1.9.2-2.8l1.3-5.5s-.3-.7-.3-1.6c0-1.5.8-2.6 1.8-2.6.9 0 1.3.7 1.3 1.4 0 .9-.6 2.3-.9 3.6-.3 1.1.6 2 1.6 2 1.9 0 3.3-2 3.3-4.9 0-2.6-1.8-4.4-4.4-4.4-3 0-4.8 2.2-4.8 4.6 0 .9.3 1.8.7 2.3l.1.3-.3 1.1c0 .2-.2.3-.4.2-1.5-.7-2.4-2.6-2.4-4.2 0-3.5 2.5-6.7 7.3-6.7 3.8 0 6.7 2.7 6.7 6.3 0 3.8-2.4 6.8-5.7 6.8-1.1 0-2.1-.6-2.5-1.3l-.7 2.6c-.2 1-.9 2.2-1.3 2.9A10 10 0 1 0 12 2z" />
              </svg>
            </a>
            <a
              href="mailto:support@amanahlife.com"
              className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center hover:border-primary transition-colors"
              aria-label="Email"
            >
              <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </a>
          </div>
        </div>

        {/* Copyright */}
        <div className="mt-6 pt-6 border-t border-border text-center">
          <p className="text-xs text-muted-foreground">
            © 2026 AmanahLife. {isAr ? 'جميع الحقوق محفوظة.' : 'All rights reserved.'}
          </p>
        </div>
      </div>
    </footer>
  );
}
