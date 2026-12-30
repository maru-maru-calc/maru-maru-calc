import { Link, Redirect, usePathname } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/BrandLogo';
import { CreatureArt } from '@/components/creature-art';
import { FloatingBubble } from '@/components/floating-bubble';
import { a11yLabel } from '@/i18n/a11y-label';
import { PLAYFUL_FONT_FAMILY } from '@/layout/fonts';
import { PUZZLES } from '@/site/page-head';
import { findPageMeant } from '@/site/pages.mjs';
import type { Language } from '@/site/pages.mjs';
import { getVisitorLanguage } from '@/site/visitor-language';

const TEXT_BASE_COLOR = '#12334A';
const TEXT_ACCENT_COLOR = '#0284C7';
const WATER_COLOR = '#C6E8F4';
const GRID = 8;

const missingCopy: Record<Language, { title: string; body: string; home: string; puzzle: string }> = {
  ja: { title: 'ページが見つかりません', body: 'アドレスが変わったか、どこかがちがっているようです。', home: 'トップページへ', puzzle: 'パズルであそぶ' },
  en: { title: 'Page not found', body: 'The address may have changed, or something in it is not quite right.', home: 'To the top page', puzzle: 'Play the puzzle' },
  'zh-hans': { title: '找不到页面', body: '网址可能已更改，或者有哪里写错了。', home: '回到首页', puzzle: '玩谜题' },
  'zh-hant': { title: '找不到頁面', body: '網址可能已更改，或者有哪裡寫錯了。', home: '回到首頁', puzzle: '玩謎題' },
  ko: { title: '페이지를 찾을 수 없어요', body: '주소가 바뀌었거나 어딘가 잘못 쓰인 것 같아요.', home: '첫 페이지로', puzzle: '퍼즐 하기' },
  de: { title: 'Seite nicht gefunden', body: 'Die Adresse hat sich geändert, oder etwas darin stimmt nicht ganz.', home: 'Zur Startseite', puzzle: 'Rätsel spielen' },
};

/** What an address leads to that there is no page at: on to the page that was meant, where that is plain, and otherwise a word about it and the ways back. */
export function MissingPage() {
  const pathname = usePathname();
  const meant = findPageMeant(pathname, { puzzles: PUZZLES });
  if (meant) {
    // What follows "?" goes along: it may hold a puzzle somebody made.
    return <Redirect href={`${meant}${typeof window === 'undefined' ? '' : window.location.search}` as '/'} />;
  }

  const copy = missingCopy[getVisitorLanguage()];
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.pageContent} testID="missing-page">
      <View pointerEvents="none" style={styles.background}>
        <FloatingBubble size={118} left="6%" top="16%" opacity={0.3} />
        <FloatingBubble size={52} left="82%" top="12%" opacity={0.36} />
        <FloatingBubble size={30} left="28%" top="10%" opacity={0.34} />
        <FloatingBubble size={92} left="76%" top="66%" opacity={0.22} />
        <FloatingBubble size={40} left="14%" top="78%" opacity={0.34} />
      </View>
      <SafeAreaView style={styles.safe}>
        <Link href="/" aria-label={a11yLabel('maru maru calc logo')} style={styles.logo}>
          <BrandLogo />
        </Link>
        <View style={styles.content}>
          {/* A diver who has found an empty bubble. */}
          <View pointerEvents="none" style={styles.scene}>
            <CreatureArt kind="diverGirl" width={148} style={styles.diver} />
            <View style={styles.bubble}>
              <View style={styles.bubbleShine} />
              <Text style={styles.question}>?</Text>
            </View>
          </View>
          <Text accessibilityRole="header" aria-level={1} style={styles.title}>{copy.title}</Text>
          <Text style={styles.body}>{copy.body}</Text>
          <View style={styles.ways}>
            <Link href="/" asChild>
              <Pressable style={styles.way} testID="missing-page-home">
                <Text style={styles.wayText}>{copy.home}</Text>
              </Pressable>
            </Link>
            <Link href="/puzzle" asChild>
              <Pressable style={StyleSheet.flatten([styles.way, styles.wayPale])} testID="missing-page-puzzle">
                <Text style={styles.wayText}>{copy.puzzle}</Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </SafeAreaView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: WATER_COLOR,
  },
  pageContent: {
    flexGrow: 1,
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  safe: {
    flex: 1,
    width: '100%',
    maxWidth: GRID * 123,
    alignSelf: 'center',
    paddingHorizontal: GRID * 3,
  },
  logo: {
    alignSelf: 'flex-start',
    paddingVertical: GRID * 2.5,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: GRID * 9,
  },
  scene: {
    width: 260,
    height: 156,
  },
  diver: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  bubble: {
    position: 'absolute',
    left: 8,
    top: 0,
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 5,
    borderColor: 'rgba(125, 211, 252, 0.85)',
    backgroundColor: 'rgba(224, 247, 255, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleShine: {
    position: 'absolute',
    left: 16,
    top: 18,
    width: 24,
    height: 11,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    transform: [{ rotate: '-34deg' }],
  },
  question: {
    color: TEXT_ACCENT_COLOR,
    fontSize: 54,
    lineHeight: 62,
    fontWeight: '900',
    fontFamily: 'Helvetica',
  },
  title: {
    marginTop: GRID * 3,
    color: TEXT_BASE_COLOR,
    fontSize: 28,
    lineHeight: 38,
    fontWeight: '900',
    fontFamily: PLAYFUL_FONT_FAMILY,
    textAlign: 'center',
    letterSpacing: 0.6,
  },
  body: {
    marginTop: GRID,
    color: TEXT_BASE_COLOR,
    fontSize: 15,
    lineHeight: 25,
    fontWeight: '500',
    fontFamily: PLAYFUL_FONT_FAMILY,
    textAlign: 'center',
  },
  ways: {
    marginTop: GRID * 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: GRID * 2,
  },
  way: {
    minWidth: GRID * 19,
    height: GRID * 7,
    paddingHorizontal: GRID * 2,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0284C7',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  wayPale: {
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    shadowOpacity: 0,
  },
  wayText: {
    color: TEXT_BASE_COLOR,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '900',
    fontFamily: PLAYFUL_FONT_FAMILY,
    letterSpacing: 0.4,
  },
});
