'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Apple,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Globe,
  Smartphone,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { LanguageSwitcher, Language } from '@/components/language-switcher';
import { translations } from '@/lib/translations';
import { launchDate } from '@/lib/waitlist';
import SplashLoader from '@/components/SplashLoader';
import { PhoneMockups } from '@/components/landing/PhoneMockups';

// The public home page. Signed-in people go straight to the app. Everyone else
// learns what Mastery is (with the app shown on two phones), that the web app
// works today, and that the Android and iPhone apps launch on the waitlist date.

const featureIcons = [Target, CalendarDays, BookOpen, Users, Wallet, TrendingUp];

const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.5, ease: 'easeOut' as const },
};

const primaryButton = 'inline-flex whitespace-nowrap items-center justify-center gap-2 rounded-full bg-violet-600 px-7 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2';
const secondaryButton = 'inline-flex whitespace-nowrap items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/15 bg-background px-7 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2';

export default function Home() {
  const router = useRouter();
  const [verse, setVerse] = useState('');
  const [authChecked, setAuthChecked] = useState(false);
  const [language, setLanguage] = useState<Language>('en');

  // Load language preference from localStorage
  useEffect(() => {
    const savedLang = localStorage.getItem('language') as Language;
    if (savedLang === 'en' || savedLang === 'fr') setLanguage(savedLang);
  }, []);

  const handleLanguageChange = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem('language', lang);
  };

  useEffect(() => {
    fetch('https://beta.ourmanna.com/api/v1/get/?format=text')
      .then(res => res.text())
      .then(setVerse)
      .catch(error => console.error('Failed to fetch Scripture:', error));
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      const supabase = createClient();
      // getSession() reads the session stored on this device (no network), so an
      // installed app opened offline still goes straight to the dashboard
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user ?? (await supabase.auth.getUser()).data.user;
      if (user) {
        router.replace('/protected');
      } else {
        setAuthChecked(true);
      }
    };
    checkAuth();
  }, [router]);

  // Show splash until auth is confirmed (non-logged-in)
  if (!authChecked) return <SplashLoader />;

  const t = translations[language];
  const date = launchDate(language);
  const withDate = (text: string) => text.replace('{date}', date);

  const apps = [
    { icon: Smartphone, title: t.androidTitle, description: t.androidDescription },
    { icon: Apple, title: t.iosTitle, description: t.iosDescription },
  ];

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-hidden bg-background selection:bg-violet-500/30">
      {/* A soft wash of colour behind the top of the page */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[640px] bg-gradient-to-b from-violet-100/70 via-violet-50/30 to-transparent dark:from-violet-950/40 dark:via-violet-950/10" />

      {/* Navbar */}
      <nav className="relative z-10 border-b border-black/5 dark:border-white/10 bg-background/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <span className="text-2xl font-black tracking-tighter text-foreground">
            MASTERY<span className="text-violet-500">.</span>
          </span>
          <div className="flex items-center gap-1 sm:gap-2">
            <Link href="/privacy" className="hidden rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground sm:inline">
              {t.privacy}
            </Link>
            <Link href="/terms" className="hidden rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground sm:inline">
              {t.terms}
            </Link>
            <LanguageSwitcher currentLanguage={language} onLanguageChange={handleLanguageChange} />
            <ThemeSwitcher />
            <Link href="/auth/login" className="ml-1 rounded-full border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-semibold transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.06]">
              {t.signIn}
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero: what Mastery is, where to get it, and the app on two phones */}
      <section className="relative z-10 px-5 pt-12 pb-16 sm:px-8 lg:pt-16">
        <div className="mx-auto grid max-w-6xl items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="text-center lg:text-left"
          >
            <Link href="/waitlist" className="group inline-flex items-center gap-2 rounded-2xl border border-violet-500/20 bg-background/80 px-4 py-1.5 text-left text-xs font-semibold text-violet-700 dark:text-violet-300 shadow-sm transition-colors hover:border-violet-500/40 sm:rounded-full sm:text-sm">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />
              {withDate(t.availability)}
              <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>

            <h1 className="mt-7 text-4xl font-bold tracking-tight text-foreground sm:text-6xl lg:text-[3.25rem] lg:leading-[1.05] xl:text-[3.6rem]">
              {t.heroTitle}
              <span className="block bg-gradient-to-r from-violet-600 to-indigo-500 bg-clip-text pb-1 text-transparent dark:from-violet-400 dark:to-indigo-300">
                {t.heroTitleAccent}
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground lg:mx-0">
              {t.heroDescription}
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap lg:justify-start">
              <Link href="/auth/sign-up" className={`${primaryButton} w-full sm:w-auto`}>
                {t.getStarted}
                <ChevronRight className="h-4 w-4" />
              </Link>
              <Link href="/waitlist" className={`${secondaryButton} w-full sm:w-auto`}>
                {t.joinWaitlist}
              </Link>
            </div>

            {/* Where it runs */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground lg:justify-start">
              <span className="inline-flex items-center gap-1.5"><Globe className="h-4 w-4 text-emerald-600" />{t.webTitle}</span>
              <span className="inline-flex items-center gap-1.5"><Smartphone className="h-4 w-4" />{t.androidTitle}</span>
              <span className="inline-flex items-center gap-1.5"><Apple className="h-4 w-4" />{t.iosTitle}</span>
            </div>
          </motion.div>

          <PhoneMockups m={t.mock} />
        </div>

        {verse && (
          <motion.figure
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="mx-auto mt-14 max-w-2xl rounded-2xl border border-black/5 dark:border-white/10 bg-background/80 px-6 py-5 text-center shadow-sm"
          >
            <figcaption className="text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400">
              {t.verseOfTheDay}
            </figcaption>
            <blockquote className="mt-2 italic leading-relaxed text-foreground/80">“{verse}”</blockquote>
          </motion.figure>
        )}
      </section>

      {/* Features */}
      <section className="relative z-10 px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <motion.div {...reveal} className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{t.featuresTitle}</h2>
            <p className="mt-4 text-lg text-muted-foreground">{t.featuresSubtitle}</p>
          </motion.div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.map((feature, index) => {
              const Icon = featureIcons[index];
              return (
                <motion.div
                  key={feature.title}
                  {...reveal}
                  transition={{ ...reveal.transition, delay: (index % 3) * 0.08 }}
                  className="rounded-2xl border border-black/5 dark:border-white/10 bg-background p-6 shadow-sm"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10">
                    <Icon className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-foreground">{feature.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Where to use it: the web app now, the store apps at launch */}
      <section className="relative z-10 bg-violet-50/50 dark:bg-white/[0.02] px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <motion.div {...reveal} className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{t.platformTitle}</h2>
            <p className="mt-4 text-lg text-muted-foreground">{withDate(t.platformSubtitle)}</p>
          </motion.div>

          <div className="mt-14 grid gap-5 lg:grid-cols-3">
            {/* The web app, ready today */}
            <motion.div {...reveal} className="flex flex-col rounded-2xl border-2 border-violet-500/30 bg-background p-7 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10">
                  <Globe className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                  {t.availableNow}
                </span>
              </div>
              <h3 className="mt-5 text-xl font-semibold text-foreground">{t.webTitle}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{t.webDescription}</p>
              <Link href="/auth/sign-up" className={`${primaryButton} mt-6 py-3 text-sm`}>
                {t.webButton}
                <ChevronRight className="h-4 w-4" />
              </Link>
            </motion.div>

            {/* The Android and iPhone apps, coming at launch */}
            {apps.map(({ icon: Icon, title, description }, index) => (
              <motion.div
                key={title}
                {...reveal}
                transition={{ ...reveal.transition, delay: (index + 1) * 0.08 }}
                className="flex flex-col rounded-2xl border border-black/5 dark:border-white/10 bg-background p-7 shadow-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
                    <Icon className="h-5 w-5 text-foreground/70" />
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {withDate(t.comingOn)}
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-semibold text-foreground">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
                <Link href="/waitlist" className={`${secondaryButton} mt-6 py-3 text-sm`}>
                  {t.waitlistButton}
                </Link>
              </motion.div>
            ))}
          </div>

          {/* Installing the web app */}
          <motion.div {...reveal} className="mt-10 rounded-2xl border border-black/5 dark:border-white/10 bg-background p-7 shadow-sm">
            <h3 className="text-lg font-semibold text-foreground">{t.installTitle}</h3>
            <ol className="mt-5 grid gap-5 md:grid-cols-3">
              {t.installSteps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <span>
                    <span className="block font-semibold text-foreground">{step.title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{step.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </motion.div>
        </div>
      </section>

      {/* Closing call to action */}
      <section className="relative z-10 px-5 py-20 sm:px-8">
        <motion.div
          {...reveal}
          className="mx-auto max-w-4xl rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-700 px-6 py-12 text-center text-white shadow-lg sm:px-12"
        >
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{t.ctaTitle}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-white/85">{t.ctaDescription}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/auth/sign-up" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 font-semibold text-violet-700 transition-colors hover:bg-violet-50 sm:w-auto">
              {t.ctaButton}
              <ChevronRight className="h-4 w-4" />
            </Link>
            <Link href="/waitlist" className="inline-flex w-full items-center justify-center rounded-full border border-white/40 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-white/10 sm:w-auto">
              {t.joinWaitlist}
            </Link>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-black/5 dark:border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-5 py-10 sm:px-8 md:flex-row md:justify-between">
          <div className="text-center md:text-left">
            <span className="text-xl font-black tracking-tighter text-foreground">
              MASTERY<span className="text-violet-500">.</span>
            </span>
            <p className="mt-1 text-sm text-muted-foreground">{t.footerTagline}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
            <Link href="/privacy" className="text-muted-foreground transition-colors hover:text-foreground">{t.privacyPolicy}</Link>
            <Link href="/terms" className="text-muted-foreground transition-colors hover:text-foreground">{t.termsConditions}</Link>
            <Link href="/waitlist" className="text-muted-foreground transition-colors hover:text-foreground">{t.appWaitlist}</Link>
            <Link href="/auth/login" className="text-muted-foreground transition-colors hover:text-foreground">{t.signIn}</Link>
            <Link href="/auth/sign-up" className="font-semibold text-violet-600 dark:text-violet-400">{t.signUp}</Link>
          </div>
        </div>
        <p className="pb-8 text-center text-xs text-muted-foreground/70">
          &copy; {new Date().getFullYear()} {t.copyright}
        </p>
      </footer>
    </div>
  );
}
