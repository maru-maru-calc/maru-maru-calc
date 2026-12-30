import { Redirect, useLocalSearchParams } from 'expo-router';

import { LandingPage } from '@/components/landing-page';
import { readLanguage } from '@/site/pages.mjs';
import { getVisitorLanguage } from '@/site/visitor-language';

/** The site's first page: the landing page in the language of the visitor's browser. */
export default function HomePage() {
  // "/?lang=en" is how a language was asked for before each had a page of its own.
  const { lang } = useLocalSearchParams<{ lang?: string }>();
  const asked = readLanguage(lang);
  return asked ? <Redirect href={`/${asked}`} /> : <LandingPage language={getVisitorLanguage()} address="/" />;
}
