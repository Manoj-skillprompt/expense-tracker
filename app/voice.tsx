import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { IconButton, Pressy } from '@/components/ui';
import { categoryLabel } from '@/constants/categories';
import { t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { useSettings } from '@/context/SettingsContext';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import { useParserContext } from '@/hooks/useParserContext';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { saveDraft } from '@/services/entries';
import { formatNPR } from '@/utils/currency';
import { dayLabel } from '@/utils/dates';
import { goBack } from '@/utils/nav';
import { parseUtterance, type ParsedUtterance } from '@/voice/parse';

const RING = {
  animationName: {
    from: { transform: [{ scale: 0.85 }], opacity: 0.7 },
    to: { transform: [{ scale: 1.35 }], opacity: 0 },
  },
  animationDuration: '2.2s',
  animationTimingFunction: 'ease-out',
  animationIterationCount: 'infinite',
} as const;

const BAR = {
  animationName: {
    '0%': { transform: [{ scaleY: 0.4 }] },
    '50%': { transform: [{ scaleY: 1 }] },
    '100%': { transform: [{ scaleY: 0.4 }] },
  },
  animationDuration: '1s',
  animationTimingFunction: 'ease-in-out',
  animationIterationCount: 'infinite',
} as const;

/** Waveform from the design: [height, colour key, delay s]. */
const WAVE: [number, 'waveLilac' | 'onPrimary' | 'sun' | 'pinkSoft', number][] = [
  [18, 'waveLilac', 0], [30, 'onPrimary', 0.1], [44, 'sun', 0.2], [26, 'onPrimary', 0.3], [38, 'pinkSoft', 0.4],
  [48, 'onPrimary', 0.5], [34, 'sun', 0.6], [22, 'onPrimary', 0.7], [40, 'pinkSoft', 0.8], [28, 'onPrimary', 0.9],
  [16, 'waveLilac', 0.2], [36, 'sun', 0.4], [24, 'onPrimary', 0.6], [14, 'waveLilac', 0.8],
];

type Mode = 'checking' | 'preprompt' | 'voice' | 'typed';

export default function VoiceScreen() {
  const db = useSQLiteContext();
  const toast = useToast();
  const { notifyChanged } = useDataVersion();
  const { colors, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const { voiceLanguage, setVoiceLanguage, quickSave, calendarMode } = useSettings();
  const { activeLedger, categoryById } = useReferenceData();
  const ctx = useParserContext();

  const [transcript, setTranscript] = useState('');
  const [typed, setTyped] = useState('');
  const [chosenMode, setMode] = useState<Mode>('checking');
  const reviewOnEnd = useRef(true);
  const transcriptRef = useRef('');
  // Recognition can end more than once (silence, Stop, error): never quick-save twice.
  const reviewing = useRef(false);
  const level = useSharedValue(0.6);

  const onTranscript = useCallback((text: string) => {
    transcriptRef.current = text;
    setTranscript(text);
  }, []);
  const onVolume = useCallback((v: number) => {
    level.set(withTiming(0.45 + v * 0.55, { duration: 120 }));
  }, [level]);

  const review = useCallback(
    async (text: string, source: 'voice' | 'manual') => {
      const said = text.trim();
      if (!said || !ctx || reviewing.current) return;
      reviewing.current = true;
      const parsed: ParsedUtterance = parseUtterance(said, ctx);
      if (quickSave && parsed.confidence === 'high' && parsed.amountPaisa) {
        const category = parsed.categoryId ? categoryById.get(parsed.categoryId) : undefined;
        let tx;
        try {
          ({ tx } = await saveDraft(db, {
            type: parsed.type,
            amountPaisa: parsed.amountPaisa,
            categoryId: parsed.categoryId,
            accountId: parsed.accountId,
            note: parsed.note,
            dateIso: parsed.dateIso,
            ledgerId: activeLedger?.id ?? null,
            nature: category?.defaultNature ?? 'need',
            source,
            transcript: said,
          }));
        } catch {
          reviewing.current = false;
          toast('Could not save. Please try again.', { tone: 'error' });
          return;
        }
        notifyChanged();
        goBack();
        toast(`${t('saved')} · ${formatNPR(parsed.amountPaisa)} ${categoryLabel(category)}`, {
          action: { label: t('undo'), onPress: () => void transactionRepo.remove(db, tx.id).then(notifyChanged) },
        });
        return;
      }
      router.replace({ pathname: '/confirm', params: { transcript: said, source } });
    },
    [ctx, quickSave, categoryById, db, activeLedger?.id, notifyChanged, toast],
  );

  const onEnd = useCallback(() => {
    level.set(withTiming(0.6));
    if (reviewOnEnd.current && transcriptRef.current.trim()) void review(transcriptRef.current, 'voice');
  }, [review, level]);

  const voice = useVoiceInput({ onTranscript, onEnd, onVolume, lang: voiceLanguage });
  const { status, listening, start, stop, abort, checkPermission } = voice;
  // No mic (Expo Go) or permission refused → the typed fallback.
  const mode: Mode = status === 'denied' || status === 'unavailable' ? 'typed' : chosenMode;

  // On open: start right away if allowed; otherwise explain first.
  useEffect(() => {
    let alive = true;
    void checkPermission().then((p) => {
      if (!alive) return;
      if (p === 'granted') {
        setMode('voice');
        reviewOnEnd.current = true;
        void start();
      } else if (p === 'ask') setMode('preprompt');
      else setMode('typed');
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  const close = () => {
    reviewOnEnd.current = false;
    abort();
    goBack();
  };
  const startOver = () => {
    reviewOnEnd.current = false;
    abort();
    transcriptRef.current = '';
    setTranscript('');
    setTimeout(() => {
      reviewOnEnd.current = true;
      void start();
    }, 150);
  };
  const stopAndReview = () => {
    if (listening) {
      reviewOnEnd.current = true;
      stop();
    } else if (transcriptRef.current.trim()) {
      void review(transcriptRef.current, 'voice');
    } else {
      reviewOnEnd.current = true;
      void start();
    }
  };
  const toggleLang = () => {
    reviewOnEnd.current = false;
    abort();
    setVoiceLanguage(voiceLanguage === 'en-US' ? 'ne-NP' : 'en-US');
  };

  const shown = mode === 'typed' ? typed : transcript;
  const parsed = useMemo(() => (ctx && shown.trim() ? parseUtterance(shown, ctx) : null), [ctx, shown]);
  const waveStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: level.value }] }));

  const lang = voiceLanguage === 'ne-NP' ? t('voice_lang_ne') : t('voice_lang_en');
  const paused = !listening;

  return (
    <View style={[styles.screen, { backgroundColor: colors.primaryDeep, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <IconButton icon="close" label={t('a11y_close')} variant="glass" onPress={close} />
        <Pressy onPress={toggleLang} accessibilityLabel={`${t('pref_voice_lang')}: ${lang}`} style={[styles.langPill, { backgroundColor: colors.glass16 }]}>
          <Icon name="globe" size={16} color={colors.onPrimary} />
          <Txt size={13} weight={700} color={colors.onPrimary}>
            {lang}
          </Txt>
        </Pressy>
      </View>

      {/* Status + live transcript */}
      <View style={{ gap: 8, marginTop: 6 }}>
        <View style={styles.status} accessibilityLiveRegion="polite">
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.sun, opacity: listening ? 1 : 0.5 }} />
          <Txt size={14} weight={700} color={colors.sun}>
            {mode === 'typed' ? t('voice_typed_status') : listening ? t('voice_listening') : t('voice_paused')}
          </Txt>
        </View>
        {mode === 'typed' ? (
          <TextInput
            value={typed}
            onChangeText={setTyped}
            placeholder={t('voice_typed_placeholder')}
            placeholderTextColor={colors.waveLilac}
            multiline
            autoFocus
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={() => void review(typed, 'manual')}
            accessibilityLabel={t('voice_typed_placeholder')}
            style={[styles.typed, { color: colors.onPrimary, fontFamily: 'BricolageGrotesque_800ExtraBold', backgroundColor: colors.glass12 }]}
          />
        ) : (
          <Transcript text={transcript} parsed={parsed} listening={listening} />
        )}
      </View>

      {/* Live chips */}
      <View style={styles.chips}>
        {parsed?.amountPaisa ? <LiveChip dot={colors.chipDotAmount} label={formatNPR(parsed.amountPaisa)} /> : null}
        {parsed?.matched.category && parsed.categoryId ? <LiveChip dot={colors.chipDotCategory} label={categoryLabel(categoryById.get(parsed.categoryId))} /> : null}
        {parsed ? (
          <View style={[styles.liveChip, { backgroundColor: colors.glass16 }]}>
            <Txt size={13} weight={700} color={colors.onPrimary}>
              {parsed.type === 'income' ? t('income') : t('expense')} · {dayLabel(parsed.dateIso, calendarMode)}
            </Txt>
          </View>
        ) : null}
      </View>

      {/* Centre: mic / pre-prompt / typed help */}
      <View style={styles.center}>
        {mode === 'preprompt' ? (
          <InfoCard
            icon="mic"
            title={t('voice_pre_title')}
            body={t('voice_pre_body')}
            action={t('voice_pre_ok')}
            onAction={() => {
              setMode('voice');
              reviewOnEnd.current = true;
              void start();
            }}
          />
        ) : mode === 'typed' ? (
          <InfoCard
            icon={status === 'denied' ? 'alert' : 'keyboard'}
            title={status === 'denied' ? t('voice_permission_title') : t('voice_unavailable_title')}
            body={status === 'denied' ? t('voice_permission_body') : t('voice_unavailable_body')}
            action={status === 'denied' ? t('voice_open_settings') : undefined}
            onAction={() => void Linking.openSettings()}
          />
        ) : (
          <>
            <Animated.View style={[styles.ring, { backgroundColor: colors.voiceRing }, RING, { animationPlayState: paused ? 'paused' : 'running' }]} />
            <Animated.View style={[styles.ring, { backgroundColor: colors.voiceRing }, RING, { animationDelay: '1.1s', animationPlayState: paused ? 'paused' : 'running' }]} />
            <View style={[styles.inner, { backgroundColor: colors.voiceInner }]} />
            <Pressy
              onPress={listening ? stopAndReview : () => { reviewOnEnd.current = true; void start(); }}
              accessibilityLabel={listening ? t('voice_stop') : t('voice_paused')}
              pressedScale={0.95}
              style={[styles.mic, { backgroundColor: colors.sun, boxShadow: shadow.mic }]}>
              <Icon name="mic" size={52} color={colors.inkCard} />
            </Pressy>
          </>
        )}
      </View>

      {/* Waveform */}
      {mode === 'voice' ? (
        <Animated.View style={[styles.wave, waveStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {WAVE.map(([h, c, delay], i) => (
            <Animated.View
              key={i}
              style={[
                { width: 5, height: h, borderRadius: 3, backgroundColor: colors[c] },
                BAR,
                { animationDelay: `${delay}s`, animationPlayState: paused ? 'paused' : 'running' },
              ]}
            />
          ))}
        </Animated.View>
      ) : null}

      {/* Try saying */}
      <View style={[styles.hint, { backgroundColor: colors.glass12 }]}>
        <Txt size={12} weight={800} letterSpacing={0.6} upper color={colors.sun}>
          {t('voice_try')}
        </Txt>
        <Txt size={14} lineHeight={21} color={colors.onPrimary}>
          {t('voice_try_examples')}
        </Txt>
      </View>

      {/* Bottom controls */}
      <View style={styles.controls}>
        <Pressy
          onPress={() => {
            reviewOnEnd.current = false;
            abort();
            router.replace('/add');
          }}
          style={styles.side}
          accessibilityLabel={t('voice_type_instead')}>
          <View style={[styles.sideIcon, { backgroundColor: colors.glass16 }]}>
            <Icon name="keyboard" size={22} color={colors.onPrimary} />
          </View>
          <Txt size={12} weight={700} color={colors.onPrimary}>
            {t('voice_type_instead')}
          </Txt>
        </Pressy>
        <Pressy
          onPress={mode === 'typed' ? () => void review(typed, 'manual') : stopAndReview}
          accessibilityLabel={t('voice_stop')}
          pressedScale={0.94}
          style={[styles.stop, { backgroundColor: colors.onPrimary, boxShadow: `0 0 0 8px ${colors.glass18}` }]}>
          {mode === 'typed' ? (
            <Icon name="arrowRight" size={28} strokeWidth={2.6} color={colors.primaryDeep} />
          ) : (
            <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: colors.danger }} />
          )}
        </Pressy>
        <Pressy
          onPress={mode === 'typed' ? () => setTyped('') : startOver}
          style={styles.side}
          accessibilityLabel={t('voice_start_over')}>
          <View style={[styles.sideIcon, { backgroundColor: colors.glass16 }]}>
            <Icon name="restart" size={22} color={colors.onPrimary} />
          </View>
          <Txt size={12} weight={700} color={colors.onPrimary}>
            {t('voice_start_over')}
          </Txt>
        </Pressy>
      </View>
    </View>
  );
}

/** The 32 px transcript with the amount on sun and the category word on pink. */
function Transcript({ text, parsed, listening }: { text: string; parsed: ParsedUtterance | null; listening: boolean }) {
  const { colors } = useTheme();
  if (!text) {
    return (
      <Txt display size={32} weight={800} lineHeight={38} letterSpacing={-0.6} color={colors.onPrimary} style={{ opacity: 0.55 }}>
        “Spent 450 on momo…”
      </Txt>
    );
  }
  const marks = [
    parsed?.spans.amount ? { span: parsed.spans.amount, bg: colors.sun } : null,
    parsed?.spans.category ? { span: parsed.spans.category, bg: colors.pinkSoft } : null,
  ]
    .filter((m): m is { span: [number, number]; bg: string } => m !== null)
    .sort((a, b) => a.span[0] - b.span[0]);
  const parts: { s: string; bg?: string }[] = [];
  let i = 0;
  for (const m of marks) {
    if (m.span[0] < i) continue;
    parts.push({ s: text.slice(i, m.span[0]) });
    parts.push({ s: text.slice(m.span[0], m.span[1]), bg: m.bg });
    i = m.span[1];
  }
  parts.push({ s: text.slice(i) });
  return (
    <Txt display size={32} weight={800} lineHeight={38} letterSpacing={-0.6} color={colors.onPrimary} accessibilityLiveRegion="polite">
      “
      {parts.map((p, k) =>
        p.bg ? (
          <Txt key={k} display size={32} weight={800} color={colors.inkCard} style={{ backgroundColor: p.bg }}>
            {` ${p.s} `}
          </Txt>
        ) : (
          p.s
        ),
      )}
      {listening ? <Txt display size={32} weight={800} color={colors.onPrimary} style={{ opacity: 0.5 }}>…</Txt> : null}”
    </Txt>
  );
}

function LiveChip({ dot, label }: { dot: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.liveChip, { backgroundColor: colors.onPrimary }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
      <Txt size={13} weight={700} color={colors.inkCard}>
        {label}
      </Txt>
    </View>
  );
}

function InfoCard({ icon, title, body, action, onAction }: { icon: 'mic' | 'alert' | 'keyboard'; title: string; body: string; action?: string; onAction: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.info, { backgroundColor: colors.glass12 }]}>
      <View style={[styles.infoIcon, { backgroundColor: colors.sun }]}>
        <Icon name={icon} size={28} color={colors.inkCard} />
      </View>
      <Txt display size={22} weight={800} color={colors.onPrimary} align="center">
        {title}
      </Txt>
      <Txt size={14} lineHeight={21} color={colors.onPrimary} align="center" style={{ opacity: 0.9 }}>
        {body}
      </Txt>
      {action ? (
        <Pressy onPress={onAction} style={[styles.infoBtn, { backgroundColor: colors.sun }]}>
          <Txt size={15} weight={800} color={colors.inkCard}>
            {action}
          </Txt>
        </Pressy>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 22, gap: 18 },
  header: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  langPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typed: { fontSize: 26, lineHeight: 32, borderRadius: 20, padding: 14, minHeight: 110, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 32 },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 180 },
  ring: { position: 'absolute', width: 250, height: 250, borderRadius: 125 },
  inner: { position: 'absolute', width: 190, height: 190, borderRadius: 95 },
  mic: { width: 128, height: 128, borderRadius: 64, alignItems: 'center', justifyContent: 'center' },
  wave: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  hint: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 92, alignItems: 'center', gap: 6 },
  sideIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stop: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  info: { borderRadius: 24, padding: 20, alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  infoIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  infoBtn: { height: 48, paddingHorizontal: 20, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
