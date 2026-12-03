import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { Card, EmptyState, SectionTitle, StatCard } from '@/components/ui/primitives';
import type { Palette } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import {
  analyticsApi,
  documentsApi,
  resolveAssetUrl,
  type ActivityEntry,
  type AnalyticsMetrics,
  type ApiDocument,
} from '@/services/api';

// Human-readable labels for the raw activity `action` codes stored server-side.
const ACTIVITY_LABELS: Record<string, string> = {
  register: 'joined the company',
  login: 'logged in',
  logout: 'logged out',
  update_profile: 'updated their profile',
  update_profile_image: 'updated their profile photo',
  upload_document: 'uploaded a document',
  delete_document: 'deleted a document',
  request_email_verification: 'requested email verification',
};

function describeActivity(entry: ActivityEntry): string {
  const label = ACTIVITY_LABELS[entry.action] || 'performed an action';
  const title = entry.metadata?.title;
  if (entry.action === 'upload_document' && title) return `${label}: ${title}`;
  return label;
}

function timeAgo(date?: string): string {
  if (!date) return '';
  const diff = Date.now() - new Date(date).getTime();
  if (!Number.isFinite(diff)) return '';
  const seconds = Math.max(0, Math.floor(diff / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function DashboardScreen() {
  const { user, refreshUser } = useAuth();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [metrics, setMetrics] = useState<AnalyticsMetrics | null>(null);
  const [documents, setDocuments] = useState<ApiDocument[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [nowTs, setNowTs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setError('');
    try {
      const [metricsData, docs, recentActivity] = await Promise.all([
        analyticsApi.metrics(),
        documentsApi.list(),
        analyticsApi.activity(),
      ]);
      setMetrics(metricsData);
      setDocuments(docs);
      // The API already caps this to the latest 5; slicing guards the client.
      setActivity(recentActivity.slice(0, 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Refetch on focus so a freshly uploaded document appears in "Recent Documents".
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Live 1s tick that powers the daily-login reset countdown.
  useEffect(() => {
    const id = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const nextResetMs = useMemo(
    () => (metrics?.nextResetAt ? new Date(metrics.nextResetAt).getTime() : null),
    [metrics?.nextResetAt]
  );
  const resetRemainingMs = nextResetMs != null ? Math.max(0, nextResetMs - nowTs) : null;
  const resetCountdown = resetRemainingMs != null ? formatCountdown(resetRemainingMs) : null;

  // When the countdown reaches 00:00:00 the daily window has rolled over — pull
  // fresh metrics so the counter shows the new day's value (starting at 0).
  const resetReached = nextResetMs != null && resetRemainingMs === 0;
  useEffect(() => {
    if (resetReached) load();
  }, [resetReached, load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([load(), refreshUser()]);
  }, [load, refreshUser]);

  const recent = documents.slice(0, 5);

  const openDocument = useCallback(async (doc: ApiDocument) => {
    const url = resolveAssetUrl(doc.filePath);
    if (!url) {
      Alert.alert('Cannot open document', 'This document has no file URL available.');
      return;
    }
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert('Cannot open document', 'No app is available to open this file type.');
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert('Cannot open document', 'Failed to open the file. Please try again.');
    }
  }, []);

  return (
    <Screen
      title={`Welcome back${user?.name ? `, ${user.name.split(' ')[0]}` : ''}`}
      subtitle="Here's what's happening across your knowledge base today."
      refreshing={refreshing}
      onRefresh={onRefresh}>
      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.destructive} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.statsGrid}>
        <StatCard
          label="Total Documents"
          value={metrics?.totalDocuments ?? 0}
          icon="document-text-outline"
          color={colors.primary}
          loading={loading}
        />
        <StatCard
          label="Active Users"
          value={metrics?.activeUsers ?? 0}
          icon="people-outline"
          color={colors.success}
          loading={loading}
        />
        <StatCard
          label="Uploads Today"
          value={metrics?.uploadsToday ?? 0}
          icon="cloud-upload-outline"
          color={colors.accent}
          loading={loading}
        />
        <Card style={styles.loginCard}>
          <View style={styles.statTop}>
            <Text style={styles.statLabel}>Daily Logins</Text>
            <View style={[styles.statIcon, { backgroundColor: `${colors.warning}1a` }]}>
              <Ionicons name="trending-up-outline" size={18} color={colors.warning} />
            </View>
          </View>
          {loading ? (
            <ActivityIndicator size="small" color={colors.warning} style={styles.statLoading} />
          ) : (
            <>
              <Text style={styles.statValue}>{metrics?.dailyLogins ?? 0}</Text>
              {resetCountdown ? (
                <Text style={styles.resetLabel}>Resets in {resetCountdown}</Text>
              ) : null}
            </>
          )}
        </Card>
      </View>

      <SectionTitle>Recent Documents</SectionTitle>
      <Card>
        {recent.length === 0 ? (
          <EmptyState
            icon="file-tray-outline"
            title={loading ? 'Loading…' : 'No documents yet'}
            message="Upload a document to start building your knowledge base."
          />
        ) : (
          recent.map((doc, index) => (
            <Pressable
              key={doc._id}
              onPress={() => openDocument(doc)}
              style={({ pressed }) => [
                styles.docRow,
                index > 0 && styles.docRowBorder,
                pressed && styles.docRowPressed,
              ]}>
              <View style={styles.docIcon}>
                <Ionicons name="document-text-outline" size={18} color={colors.primary} />
              </View>
              <View style={styles.docInfo}>
                <Text style={styles.docTitle} numberOfLines={1}>
                  {doc.title}
                </Text>
                <Text style={styles.docMeta} numberOfLines={1}>
                  {doc.description || 'Uncategorized'}
                </Text>
              </View>
              <Text style={styles.docDate}>
                {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : ''}
              </Text>
              <Ionicons name="open-outline" size={16} color={colors.primary} />
            </Pressable>
          ))
        )}
      </Card>

      <SectionTitle>Team Activity</SectionTitle>
      <Card>
        {activity.length === 0 ? (
          <EmptyState
            icon="pulse-outline"
            title={loading ? 'Loading…' : 'No team activity yet'}
            message="Actions from your teammates will show up here."
          />
        ) : (
          activity.map((entry, index) => {
            const avatarUrl = resolveAssetUrl(entry.user?.avatar);
            const initial = (entry.user?.name || '?').charAt(0).toUpperCase();
            return (
              <View
                key={entry.id}
                style={[styles.docRow, index > 0 && styles.docRowBorder]}>
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.activityAvatar} />
                ) : (
                  <View style={styles.activityAvatarFallback}>
                    <Text style={styles.activityAvatarText}>{initial}</Text>
                  </View>
                )}
                <View style={styles.docInfo}>
                  <Text style={styles.docTitle} numberOfLines={1}>
                    {entry.user?.name || 'Unknown user'}
                  </Text>
                  <Text style={styles.docMeta} numberOfLines={1}>
                    {describeActivity(entry)}
                  </Text>
                </View>
                <Text style={styles.docDate}>{timeAgo(entry.createdAt)}</Text>
              </View>
            );
          })
        )}
      </Card>
    </Screen>
  );
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

const createStyles = (c: Palette, dark: boolean) =>
  StyleSheet.create({
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: dark ? '#450a0a' : '#fef2f2',
      borderColor: dark ? '#7f1d1d' : '#fecaca',
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 10,
      padding: 12,
      marginBottom: 16,
    },
    errorText: {
      flex: 1,
      color: dark ? '#fca5a5' : '#b91c1c',
      fontSize: 13,
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    loginCard: {
      flexBasis: '48%',
      flexGrow: 1,
      marginBottom: 12,
    },
    statTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    statLabel: {
      fontSize: 13,
      color: c.textMuted,
      fontWeight: '500',
      flexShrink: 1,
    },
    statIcon: {
      width: 32,
      height: 32,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statValue: {
      marginTop: 10,
      fontSize: 26,
      fontWeight: '700',
      color: c.text,
    },
    statLoading: {
      marginTop: 14,
    },
    resetLabel: {
      marginTop: 6,
      fontSize: 11,
      fontWeight: '600',
      color: c.warning,
    },
    docRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
    },
    docRowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    docRowPressed: {
      opacity: 0.6,
    },
    docIcon: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: `${c.primary}1a`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    docInfo: {
      flex: 1,
    },
    docTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: c.text,
    },
    docMeta: {
      fontSize: 13,
      color: c.textMuted,
      marginTop: 2,
    },
    docDate: {
      fontSize: 12,
      color: c.textMuted,
    },
    activityAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
    },
    activityAvatarFallback: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    activityAvatarText: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: '600',
    },
  });
