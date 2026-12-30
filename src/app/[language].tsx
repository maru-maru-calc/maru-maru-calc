import { useLocalSearchParams } from 'expo-router';

import { LandingPage } from '@/components/landing-page';
import { MissingPage } from '@/components/missing-page';
import { LANGUAGES } from '@/site/pages.mjs';

/** The landing page in one language ("/en"). Any other word in its place is an address there is no page at. */
export default function LanguagePage() {
  const { language: word } = useLocalSearchParams<{ language: string }>();
  const language = LANGUAGES.find((known) => known === word);
  return language ? <LandingPage language={language} address={`/${language}`} /> : <MissingPage />;
}
