import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { Card, EmptyState, SectionTitle, TextField } from '@/components/ui/primitives';
import { canReviewJoinRequests } from '@/constants/roles';
import type { Palette } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import {
  notificationsApi,
  resolveAssetUrl,
  type NotificationsResult,
  type PendingRequest,
} from '@/services/api';

export default function NotificationsScreen() {
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [data, setData] = useState<NotificationsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<PendingRequest | null>(null);
  const [rejectMessage, setRejectMessage] = useState('');

  const canReview = canReviewJoinRequests(user?.role);
  const requests = data?.pendingRequests ?? [];
  const items = data?.items ?? [];

  const formatRelativeTime = (iso?: string) => {
    if (!iso) return '';
    const diffMs = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `${hours}h ago`;
  };

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await notificationsApi.list());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
  }, [load]);

  const removeRequest = (id: string) =>
    setData((prev) =>
      prev
        ? { ...prev, pendingRequests: prev.pendingRequests.filter((r) => r._id !== id) }
        : prev
    );

  const approve = async (req: PendingRequest) => {
    setBusyId(req._id);
    setError('');
    try {
      await notificationsApi.handleRequest(req._id, 'approve');
      removeRequest(req._id);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve request');
    } finally {
      setBusyId(null);
    }
  };

  const openReject = (req: PendingRequest) => {
    Haptics.selectionAsync();
    setRejectMessage('');
    setRejectTarget(req);
  };

  const confirmReject = async () => {
    const target = rejectTarget;
    if (!target) return;
    setBusyId(target._id);
    setError('');
    try {
      await notificationsApi.handleRequest(target._id, 'reject', rejectMessage.trim() || undefined);
      removeRequest(target._id);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRejectTarget(null);
      setRejectMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject request');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen
      title="Notifications"
      subtitle="Stay updated with your team's activities."
      refreshing={refreshing}
      onRefresh={onRefresh}>
      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.destructive} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {canReview ? (
        <>
          <SectionTitle>Pending Join Requests</SectionTitle>
          {loading ? (
            <Card>
              <Text style={styles.mutedCenter}>Loading requests…</Text>
            </Card>
          ) : requests.length === 0 ? (
            <Card>
              <EmptyState
                icon="checkmark-done-outline"
                title="No pending requests"
                message="New join requests from your invite code will appear here."
              />
            </Card>
          ) : (
            requests.map((req) => {
              const avatarUri = resolveAssetUrl(req.avatar);
              const busy = busyId === req._id;
              return (
                <Card key={req._id} style={styles.card}>
                  <View style={styles.row}>
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
                    ) : (
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {req.name?.charAt(0)?.toUpperCase() ?? 'U'}
                        </Text>
                      </View>
                    )}
                    <View style={styles.info}>
                      <Text style={styles.name} numberOfLines={1}>
                        {req.name}
                      </Text>
                      <Text style={styles.email} numberOfLines={1}>
                        {req.email}
                      </Text>
                      {req.createdAt ? (
                        <Text style={styles.date}>
                          Requested {new Date(req.createdAt).toLocaleDateString()}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => approve(req)}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.actionButton,
                        styles.approveButton,
                        (pressed || busy) && styles.actionPressed,
                      ]}>
                      <Ionicons name="checkmark-circle-outline" size={16} color="#ffffff" />
                      <Text style={styles.approveText}>Approve</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => openReject(req)}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.actionButton,
                        styles.rejectButton,
                        (pressed || busy) && styles.actionPressed,
                      ]}>
                      <Ionicons name="close-circle-outline" size={16} color={colors.destructive} />
                      <Text style={styles.rejectText}>Reject</Text>
                    </Pressable>
                  </View>
                </Card>
              );
            })
          )}
        </>
      ) : null}

      <SectionTitle>Recent Document Uploads</SectionTitle>
      {loading ? (
        <Card>
          <Text style={styles.mutedCenter}>Loading notifications…</Text>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon="notifications-outline"
            title="No recent uploads"
            message="Documents uploaded to your company in the last 12 hours will appear here."
          />
        </Card>
      ) : (
        items.map((item) => (
          <Card key={item.id} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.docIcon}>
                <Ionicons name="document-text-outline" size={22} color={colors.primary} />
              </View>
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.email} numberOfLines={1}>
                  {item.documentTitle}
                </Text>
                <Text style={styles.date} numberOfLines={1}>
                  {[
                    item.uploadedBy ? `Uploaded by ${item.uploadedBy}` : null,
                    formatRelativeTime(item.createdAt),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </View>
          </Card>
        ))
      )}

      <Modal
        visible={!!rejectTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reject Join Request</Text>
            <Text style={styles.modalSubtitle}>
              {rejectTarget?.name} will be notified that their request was declined.
            </Text>
            <TextField
              label="Reason (optional)"
              value={rejectMessage}
              onChangeText={setRejectMessage}
              placeholder="e.g. Not part of this team"
              multiline
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setRejectTarget(null)}
                style={({ pressed }) => [styles.modalCancel, pressed && styles.actionPressed]}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmReject}
                disabled={busyId === rejectTarget?._id}
                style={({ pressed }) => [
                  styles.modalConfirm,
                  (pressed || busyId === rejectTarget?._id) && styles.actionPressed,
                ]}>
                <Text style={styles.modalConfirmText}>Reject</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const createStyles = (c: Palette, dark: boolean) =>
  StyleSheet.create({
    card: {
      marginBottom: 12,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImage: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: c.border,
    },
    avatarText: {
      color: '#ffffff',
      fontSize: 18,
      fontWeight: '700',
    },
    docIcon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: `${c.primary}1a`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: {
      flex: 1,
    },
    name: {
      fontSize: 15,
      fontWeight: '600',
      color: c.text,
    },
    email: {
      fontSize: 13,
      color: c.textMuted,
      marginTop: 2,
    },
    date: {
      fontSize: 12,
      color: c.textMuted,
      marginTop: 2,
    },
    actions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 14,
    },
    actionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: 10,
      paddingVertical: 11,
    },
    approveButton: {
      backgroundColor: c.success,
    },
    rejectButton: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.destructive,
    },
    actionPressed: {
      opacity: 0.8,
    },
    approveText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '600',
    },
    rejectText: {
      color: c.destructive,
      fontSize: 14,
      fontWeight: '600',
    },
    mutedCenter: {
      textAlign: 'center',
      color: c.textMuted,
      paddingVertical: 20,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: dark ? '#450a0a' : '#fef2f2',
      borderColor: dark ? '#7f1d1d' : '#fecaca',
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 10,
      padding: 12,
      marginBottom: 12,
    },
    errorText: {
      flex: 1,
      color: dark ? '#fca5a5' : '#b91c1c',
      fontSize: 13,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      padding: 24,
    },
    modalCard: {
      backgroundColor: c.surface,
      borderRadius: 16,
      padding: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: c.text,
    },
    modalSubtitle: {
      fontSize: 13,
      color: c.textMuted,
      marginTop: 4,
      marginBottom: 16,
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
    },
    modalCancel: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      paddingVertical: 13,
    },
    modalCancelText: {
      color: c.text,
      fontSize: 15,
      fontWeight: '600',
    },
    modalConfirm: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
      backgroundColor: c.destructive,
      paddingVertical: 13,
    },
    modalConfirmText: {
      color: '#ffffff',
      fontSize: 15,
      fontWeight: '600',
    },
  });
