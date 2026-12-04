import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/useTheme';

import { Icon } from './Icon';
import { Txt } from './Txt';

/**
 * Candy Pop toast: an ink pill with a sun check and an optional action (Undo).
 * Every screen is a JS stack screen, so one host at the root draws above all of
 * them. Bottom sheets are native Modals (their own window, above the root), so
 * each open sheet renders its own host and the root one steps aside meanwhile.
 */
export interface ToastOptions {
  action?: { label: string; onPress: () => void };
  /** Default 2.6 s; 5 s when there is an action. */
  durationMs?: number;
  tone?: 'success' | 'info' | 'error';
}

interface ToastState extends ToastOptions {
  message: string;
  seq: number;
}

type Show = (message: string, options?: ToastOptions) => void;

const ShowContext = createContext<Show | null>(null);
const StateContext = createContext<{
  toast: ToastState | null;
  dismiss: () => void;
  /** Hosts mounted inside open Modals; while > 0 the root host draws nothing. */
  modalHosts: number;
  registerModalHost: () => () => void;
} | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const [modalHosts, setModalHosts] = useState(0);
  const registerModalHost = useCallback(() => {
    setModalHosts((n) => n + 1);
    return () => setModalHosts((n) => n - 1);
  }, []);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback<Show>((message, options = {}) => {
    if (timer.current) clearTimeout(timer.current);
    seq.current += 1;
    setToast({ message, seq: seq.current, ...options });
    timer.current = setTimeout(() => setToast(null), options.durationMs ?? (options.action ? 5000 : 2600));
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const state = useMemo(
    () => ({ toast, dismiss, modalHosts, registerModalHost }),
    [toast, dismiss, modalHosts, registerModalHost],
  );
  // `show` is stable, so screens that only show toasts never re-render because of one.
  return (
    <ShowContext.Provider value={show}>
      <StateContext.Provider value={state}>{children}</StateContext.Provider>
    </ShowContext.Provider>
  );
}

export function useToast(): Show {
  const show = useContext(ShowContext);
  if (!show) throw new Error('useToast must be used inside <ToastProvider>');
  return show;
}

export function ToastHost({ bottomOffset = 112, inModal = false }: { bottomOffset?: number; inModal?: boolean }) {
  const ctx = useContext(StateContext);
  const register = ctx?.registerModalHost;
  useEffect(() => (inModal && register ? register() : undefined), [inModal, register]);
  const { colors, radius, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));
  const toast = ctx?.toast ?? null;

  useEffect(() => {
    if (!toast) return;
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 7, tension: 80 }).start();
  }, [toast, anim]);

  if (!ctx || !toast) return null;
  // Inside a Modal the root host would draw a second, dimmed copy behind the sheet.
  if (!inModal && ctx.modalHosts > 0) return null;
  const icon = toast.tone === 'error' ? 'alert' : toast.tone === 'info' ? 'bell' : 'check';

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + bottomOffset }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[
          styles.pill,
          {
            backgroundColor: colors.badgeBg,
            borderRadius: radius.button,
            boxShadow: shadow.floating,
            opacity: anim,
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          },
        ]}>
        <View style={[styles.check, { backgroundColor: toast.tone === 'error' ? colors.danger : colors.sun }]}>
          <Icon name={icon} size={14} strokeWidth={3} color={toast.tone === 'error' ? colors.onPrimary : colors.badgeBg} />
        </View>
        <Txt size={14} weight={700} color={colors.badgeFg} style={styles.msg} numberOfLines={2}>
          {toast.message}
        </Txt>
        {toast.action ? (
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            onPress={() => {
              toast.action?.onPress();
              ctx.dismiss();
            }}
            style={styles.action}>
            <Txt size={14} weight={800} color={colors.sunDeep}>
              {toast.action.label}
            </Txt>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 12, paddingRight: 16, maxWidth: 480 },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  msg: { flexShrink: 1 },
  action: { paddingLeft: 8, minHeight: 24, justifyContent: 'center' },
});
