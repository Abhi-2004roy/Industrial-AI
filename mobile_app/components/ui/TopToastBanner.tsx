import { Ionicons } from '@expo/vector-icons';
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
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Palette } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';

const TOAST_DURATION_MS = 2000;
const ANIMATION_MS = 220;
const HIDDEN_Y = -120;

interface ToastData {
  title: string;
  documentTitle: string;
}

interface TopToastContextValue {
  showDocumentToast: (
    documentTitle: string,
    meta?: { id?: string; createdAt?: string }
  ) => void;
  /** Returns true if this document is newer than the last seen one, and updates memory. */
  checkAndMarkDocument: (id: string, createdAt: string, triggerToast?: boolean) => boolean;
}

const TopToastContext = createContext<TopToastContextValue | null>(null);

export function TopToastProvider({ children }: { children: ReactNode }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [toast, setToast] = useState<ToastData | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSeenRef = useRef<{ id: string; createdAtMs: number } | null>(null);

  const translateY = useSharedValue(HIDDEN_Y);
  const opacity = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  const hide = useCallback(() => {
    translateY.value = withTiming(HIDDEN_Y, {
      duration: ANIMATION_MS,
      easing: Easing.in(Easing.cubic),
    });
    opacity.value = withTiming(0, { duration: ANIMATION_MS });
  }, [opacity, translateY]);

  const showDocumentToast = useCallback(
    (documentTitle: string, meta?: { id?: string; createdAt?: string }) => {
      if (meta?.id) {
        const createdAtMs = meta.createdAt ? new Date(meta.createdAt).getTime() : Date.now();
        lastSeenRef.current = {
          id: meta.id,
          createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
        };
      }

      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      setToast({
        title: 'A new document uploaded',
        documentTitle: documentTitle.trim() || 'Untitled document',
      });

      translateY.value = withTiming(0, {
        duration: ANIMATION_MS,
        easing: Easing.out(Easing.cubic),
      });
      opacity.value = withTiming(1, { duration: ANIMATION_MS });

      timerRef.current = setTimeout(() => {
        hide();
        timerRef.current = null;
      }, TOAST_DURATION_MS);
    },
    [hide, opacity, translateY]
  );

  const checkAndMarkDocument = useCallback(
    (id: string, createdAt: string, triggerToast = true) => {
      const createdAtMs = new Date(createdAt).getTime();
      const prev = lastSeenRef.current;

      if (!prev) {
        lastSeenRef.current = {
          id,
          createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
        };
        return false;
      }

      const isNewer =
        id !== prev.id &&
        Number.isFinite(createdAtMs) &&
        createdAtMs > prev.createdAtMs;

      if (isNewer) {
        lastSeenRef.current = { id, createdAtMs };
        return triggerToast;
      }
      return false;
    },
    []
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const value = useMemo<TopToastContextValue>(
    () => ({ showDocumentToast, checkAndMarkDocument }),
    [showDocumentToast, checkAndMarkDocument]
  );

  return (
    <TopToastContext.Provider value={value}>
      <View style={styles.container} pointerEvents="box-none">
        {children}
        <Animated.View
          pointerEvents="none"
          style={[styles.overlay, { top: insets.top + 8 }, animatedStyle]}>
          {toast ? (
            <View style={styles.pill}>
              <View style={styles.iconWrap}>
                <Ionicons name="document-text-outline" size={18} color={colors.primary} />
              </View>
              <View style={styles.textWrap}>
                <Text style={styles.title} numberOfLines={1}>
                  {toast.title}
                </Text>
                <Text style={styles.subtitle} numberOfLines={1}>
                  {toast.documentTitle}
                </Text>
              </View>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </TopToastContext.Provider>
  );
}

export function useTopToast() {
  const ctx = useContext(TopToastContext);
  if (!ctx) {
    throw new Error('useTopToast must be used within TopToastProvider');
  }
  return ctx;
}

const createStyles = (c: Palette, dark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    overlay: {
      position: 'absolute',
      left: 16,
      right: 16,
      zIndex: 9999,
      alignItems: 'center',
    },
    pill: {
      width: '100%',
      maxWidth: 460,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: dark ? '#1e293b' : '#ffffff',
      borderColor: c.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 11,
      shadowColor: '#000000',
      shadowOpacity: dark ? 0.35 : 0.14,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 8,
    },
    iconWrap: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: `${c.primary}1a`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textWrap: {
      flex: 1,
    },
    title: {
      fontSize: 13,
      fontWeight: '700',
      color: c.text,
    },
    subtitle: {
      fontSize: 12,
      color: c.textMuted,
      marginTop: 1,
    },
  });
