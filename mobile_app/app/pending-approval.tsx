import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Screen } from '@/components/ui/Screen';
import { Card, PrimaryButton, TextField } from '@/components/ui/primitives';
import type { Palette } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { ApiError, companiesApi } from '@/services/api';

type StatusKey = 'PENDING' | 'REJECTED' | 'KICKED' | 'NONE';

/**
 * Approval gate shown whenever the user is authenticated but not an APPROVED
 * company member (see `app/_layout.tsx`). Renders a dedicated view for each of
 * the four non-approved backend states: PENDING / REJECTED / KICKED / NONE.
 */
export default function PendingApprovalScreen() {
  const { user, refreshUser, signOut } = useAuth();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const status = (user?.approvalStatus ?? 'NONE') as StatusKey;
  const companyName = user?.company?.name ?? 'the company';

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rateLimited, setRateLimited] = useState(false);
  const [formMode, setFormMode] = useState<'join' | 'create'>('join');
  const [inviteCode, setInviteCode] = useState('');
  const [companyNameInput, setCompanyNameInput] = useState('');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setRateLimited(false);
    try {
      await fn();
    } catch (err) {
      setRateLimited(err instanceof ApiError && err.status === 429);
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const onCheckStatus = () =>
    run(async () => {
      await refreshUser();
      await Haptics.selectionAsync();
    });

  const onCancelRequest = () =>
    run(async () => {
      await companiesApi.cancelRequest();
      await refreshUser();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });

  const onJoin = () =>
    run(async () => {
      const code = inviteCode.trim().toUpperCase();
      if (!code) throw new Error('Enter the company invite code');
      await companiesApi.joinByCode(code);
      await refreshUser();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });

  const onCreate = () =>
    run(async () => {
      const name = companyNameInput.trim();
      if (!name) throw new Error('Enter your company name');
      await companiesApi.createCompany(name);
      await refreshUser();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });

  const onLogout = async () => {
    await Haptics.selectionAsync();
    await signOut();
  };

  const statusMeta: Record<StatusKey, { icon: keyof typeof Ionicons.glyphMap; color: string; title: string; message: string }> = {
    PENDING: {
      icon: 'hourglass-outline',
      color: colors.warning,
      title: 'Awaiting Approval',
      message: `Your request to join ${companyName} is pending review by a CEO, CFO, or Manager.`,
    },
    REJECTED: {
      icon: 'close-circle-outline',
      color: colors.destructive,
      title: 'Request Declined',
      message: `Your request to join ${companyName} was declined.`,
    },
    KICKED: {
      icon: 'ban-outline',
      color: colors.destructive,
      title: 'Removed from Company',
      message: `You were removed from ${companyName}.`,
    },
    NONE: {
      icon: 'business-outline',
      color: colors.primary,
      title: 'No Company Yet',
      message: 'Join an existing company with an invite code, or create your own.',
    },
  };

  const meta = statusMeta[status];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Screen title="Account Status" subtitle="Your access to the workspace is not yet active.">
      <Card style={styles.statusCard}>
        <View style={[styles.statusIcon, { backgroundColor: `${meta.color}1a` }]}>
          <Ionicons name={meta.icon} size={30} color={meta.color} />
        </View>
        <Text style={styles.statusTitle}>{meta.title}</Text>
        <Text style={styles.statusMessage}>{meta.message}</Text>
        {user?.email ? <Text style={styles.statusEmail}>Signed in as {user.email}</Text> : null}
      </Card>

      {status === 'KICKED' ? (
        <View style={styles.warningCard}>
          <View style={styles.warningHeader}>
            <Ionicons name="warning-outline" size={18} color={colors.destructive} />
            <Text style={styles.warningTitle}>Access revoked</Text>
          </View>
          <Text style={styles.warningMessage}>
            {user?.statusMessage?.trim() || 'You no longer have access to this company.'}
          </Text>
          {user?.statusUpdatedBy?.trim() ? (
            <Text style={styles.warningBy}>By {user.statusUpdatedBy}</Text>
          ) : null}
        </View>
      ) : null}

      {status === 'REJECTED' ? (
        <View style={styles.infoCard}>
          <Text style={styles.infoMessage}>
            {user?.statusMessage?.trim() || 'Your join request was declined.'}
          </Text>
          {user?.statusUpdatedBy?.trim() ? (
            <Text style={styles.infoBy}>By {user.statusUpdatedBy}</Text>
          ) : null}
        </View>
      ) : null}

      {error ? (
        <View style={[styles.errorBox, rateLimited && styles.errorBoxWarn]}>
          <Ionicons
            name={rateLimited ? 'time-outline' : 'alert-circle-outline'}
            size={16}
            color={colors.destructive}
          />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {status === 'PENDING' ? (
        <View style={styles.actions}>
          <PrimaryButton
            label={busy ? 'Checking…' : 'Check Status'}
            icon="refresh-outline"
            onPress={onCheckStatus}
            loading={busy}
          />
          <PrimaryButton
            label="Cancel & Try Another Company"
            icon="swap-horizontal-outline"
            variant="ghost"
            onPress={onCancelRequest}
            disabled={busy}
          />
        </View>
      ) : null}

      {status === 'REJECTED' ? (
        <View style={styles.actions}>
          <PrimaryButton
            label="Try Another Company"
            icon="swap-horizontal-outline"
            onPress={onCancelRequest}
            loading={busy}
          />
        </View>
      ) : null}

      {status === 'KICKED' ? (
        <View style={styles.actions}>
          <PrimaryButton
            label="Join Another Company"
            icon="enter-outline"
            onPress={onCancelRequest}
            loading={busy}
          />
        </View>
      ) : null}

      {status === 'NONE' ? (
        <>
          <View style={styles.tabs}>
            <Pressable
              onPress={() => setFormMode('join')}
              style={[styles.tab, formMode === 'join' && styles.tabActive]}>
              <Ionicons
                name="enter-outline"
                size={16}
                color={formMode === 'join' ? '#ffffff' : colors.textMuted}
              />
              <Text style={[styles.tabLabel, formMode === 'join' && styles.tabLabelActive]}>
                Join with Code
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFormMode('create')}
              style={[styles.tab, formMode === 'create' && styles.tabActive]}>
              <Ionicons
                name="business-outline"
                size={16}
                color={formMode === 'create' ? '#ffffff' : colors.textMuted}
              />
              <Text style={[styles.tabLabel, formMode === 'create' && styles.tabLabelActive]}>
                Create Company
              </Text>
            </Pressable>
          </View>

          <Card>
            {formMode === 'join' ? (
              <>
                <TextField
                  label="Company Invite Code"
                  value={inviteCode}
                  onChangeText={(text) => setInviteCode(text.toUpperCase())}
                  placeholder="IAI-XXXXXX"
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
                <Text style={styles.helper}>
                  Ask your company CEO, CFO, or Manager for the invite code.
                </Text>
                <PrimaryButton
                  label={busy ? 'Requesting…' : 'Request to Join'}
                  icon="enter-outline"
                  onPress={onJoin}
                  loading={busy}
                />
              </>
            ) : (
              <>
                <TextField
                  label="Company Name"
                  value={companyNameInput}
                  onChangeText={setCompanyNameInput}
                  placeholder="Acme Industrial"
                  autoCapitalize="words"
                />
                <Text style={styles.helper}>
                  You will become the CEO and receive a private invite code for your team.
                </Text>
                <PrimaryButton
                  label={busy ? 'Creating…' : 'Create Company'}
                  icon="business-outline"
                  onPress={onCreate}
                  loading={busy}
                />
              </>
            )}
          </Card>
        </>
      ) : null}

      <Pressable
        onPress={onLogout}
        style={({ pressed }) => [styles.logout, pressed && styles.logoutPressed]}>
        <Ionicons name="log-out-outline" size={18} color={colors.destructive} />
        <Text style={styles.logoutText}>Logout</Text>
      </Pressable>
      </Screen>
    </SafeAreaView>
  );
}

const createStyles = (c: Palette, dark: boolean) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: c.background,
    },
    statusCard: {
      alignItems: 'center',
      paddingVertical: 28,
      gap: 8,
      marginBottom: 16,
    },
    statusIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    statusTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: c.text,
      textAlign: 'center',
    },
    statusMessage: {
      fontSize: 14,
      color: c.textMuted,
      textAlign: 'center',
      lineHeight: 20,
      paddingHorizontal: 8,
    },
    statusEmail: {
      marginTop: 4,
      fontSize: 12,
      color: c.muted,
    },
    warningCard: {
      backgroundColor: dark ? '#450a0a' : '#fef2f2',
      borderColor: dark ? '#7f1d1d' : '#fecaca',
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 14,
      padding: 16,
      gap: 6,
      marginBottom: 16,
    },
    warningHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    warningTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: dark ? '#fca5a5' : '#b91c1c',
    },
    warningMessage: {
      fontSize: 14,
      color: dark ? '#fecaca' : '#7f1d1d',
      lineHeight: 20,
    },
    warningBy: {
      fontSize: 12,
      color: dark ? '#fca5a5' : '#b91c1c',
      fontStyle: 'italic',
    },
    infoCard: {
      backgroundColor: c.surfaceAlt,
      borderColor: c.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 14,
      padding: 16,
      gap: 6,
      marginBottom: 16,
    },
    infoMessage: {
      fontSize: 14,
      color: c.text,
      lineHeight: 20,
    },
    infoBy: {
      fontSize: 12,
      color: c.textMuted,
      fontStyle: 'italic',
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
      marginBottom: 16,
    },
    errorBoxWarn: {
      backgroundColor: dark ? '#422006' : '#fffbeb',
      borderColor: dark ? '#78350f' : '#fde68a',
    },
    errorText: {
      flex: 1,
      color: dark ? '#fca5a5' : '#b91c1c',
      fontSize: 13,
    },
    actions: {
      gap: 12,
      marginBottom: 16,
    },
    tabs: {
      flexDirection: 'row',
      gap: 8,
      backgroundColor: c.surfaceAlt,
      borderRadius: 12,
      padding: 4,
      marginBottom: 14,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 9,
    },
    tabActive: {
      backgroundColor: c.primary,
    },
    tabLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: c.textMuted,
    },
    tabLabelActive: {
      color: '#ffffff',
    },
    helper: {
      marginTop: -6,
      marginBottom: 16,
      fontSize: 12,
      color: c.textMuted,
    },
    logout: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      paddingVertical: 14,
      marginTop: 8,
    },
    logoutPressed: {
      opacity: 0.7,
    },
    logoutText: {
      color: c.destructive,
      fontSize: 15,
      fontWeight: '600',
    },
  });
