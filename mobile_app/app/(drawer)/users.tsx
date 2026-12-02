import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { Badge, Card, EmptyState, SectionTitle, TextField } from '@/components/ui/primitives';
import {
  assignableRoles,
  canKickRole,
  canManageUsers,
  roleColor,
  roleLabel,
  type Role,
} from '@/constants/roles';
import type { Palette } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import {
  ApiError,
  resolveAssetUrl,
  usersApi,
  type ApiUser,
  type CompanyUsersResult,
} from '@/services/api';

export default function UsersScreen() {
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [data, setData] = useState<CompanyUsersResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [roleTarget, setRoleTarget] = useState<ApiUser | null>(null);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [kickTarget, setKickTarget] = useState<ApiUser | null>(null);
  const [kickMessage, setKickMessage] = useState('');
  const [modalError, setModalError] = useState('');

  const actorRole = user?.role;
  const canManage = canManageUsers(actorRole);
  const company = data?.company ?? null;
  const members = data?.users ?? [];

  const counts = { CEO: 0, CFO: 0, MANAGER: 0, EMPLOYEE: 0 } as Record<Role, number>;
  members.forEach((member) => {
    if (counts[member.role] !== undefined) counts[member.role] += 1;
  });

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await usersApi.list());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load team');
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

  const onShareInvite = async () => {
    if (!company?.inviteCode) return;
    await Haptics.selectionAsync();
    try {
      await Share.share({
        message: `Join ${company.name ?? 'our company'} on Industrial AI with invite code: ${company.inviteCode}`,
      });
    } catch {
      // Share sheet dismissed.
    }
  };

  const openRoleModal = (target: ApiUser) => {
    Haptics.selectionAsync();
    setModalError('');
    setSelectedRole(null);
    setRoleTarget(target);
  };

  const confirmRoleChange = async () => {
    const target = roleTarget;
    if (!target || !selectedRole) return;
    setBusyId(target._id);
    setModalError('');
    try {
      await usersApi.updateRole(target._id, selectedRole as 'CFO' | 'MANAGER' | 'EMPLOYEE');
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRoleTarget(null);
      setSelectedRole(null);
      await load();
    } catch (err) {
      // Surface 409 role-cap errors (1 CFO / 2 Managers) inline in the modal.
      setModalError(
        err instanceof ApiError && err.status === 409
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to change role'
      );
    } finally {
      setBusyId(null);
    }
  };

  const openKickModal = (target: ApiUser) => {
    Haptics.selectionAsync();
    setModalError('');
    setKickMessage('');
    setKickTarget(target);
  };

  const confirmKick = async () => {
    const target = kickTarget;
    if (!target) return;
    const message = kickMessage.trim();
    if (message.length < 3) {
      setModalError('Please enter a reason (at least 3 characters).');
      return;
    }
    setBusyId(target._id);
    setModalError('');
    try {
      await usersApi.kick(target._id, message);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setKickTarget(null);
      setKickMessage('');
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to remove member');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen
      title="User Management"
      subtitle="Manage your team members and their permissions."
      refreshing={refreshing}
      onRefresh={onRefresh}>
      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.destructive} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <Card style={styles.summaryCard}>
        <View style={styles.summaryHeader}>
          <View style={styles.summaryIcon}>
            <Ionicons name="business-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.summaryInfo}>
            <Text style={styles.summaryLabel}>Company</Text>
            <Text style={styles.summaryName} numberOfLines={1}>
              {company?.name ?? '—'}
            </Text>
          </View>
        </View>

        {company?.inviteCode ? (
          <Pressable
            onPress={onShareInvite}
            style={({ pressed }) => [styles.invitePill, pressed && styles.pressed]}>
            <Ionicons name="key-outline" size={15} color={colors.primary} />
            <Text style={styles.inviteCode}>{company.inviteCode}</Text>
            <Ionicons name="share-social-outline" size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}

        <View style={styles.slotsRow}>
          <View style={styles.slot}>
            <Text style={styles.slotLabel}>CEO</Text>
            <Text style={styles.slotValue}>{counts.CEO}/1</Text>
          </View>
          <View style={styles.slotDivider} />
          <View style={styles.slot}>
            <Text style={styles.slotLabel}>CFO</Text>
            <Text style={styles.slotValue}>{counts.CFO}/1</Text>
          </View>
          <View style={styles.slotDivider} />
          <View style={styles.slot}>
            <Text style={styles.slotLabel}>Managers</Text>
            <Text style={styles.slotValue}>{counts.MANAGER}/2</Text>
          </View>
        </View>
      </Card>

      <SectionTitle>Team Members</SectionTitle>

      {loading ? (
        <Card>
          <Text style={styles.mutedCenter}>Loading team…</Text>
        </Card>
      ) : members.length === 0 ? (
        <Card>
          <EmptyState
            icon="people-outline"
            title="No members yet"
            message="Approved team members will appear here."
          />
        </Card>
      ) : (
        members.map((member) => {
          const isSelf = member._id === user?._id;
          const avatarUri = resolveAssetUrl(member.avatar);
          const options = actorRole
            ? assignableRoles(actorRole as Role, member.role).filter(() => !isSelf)
            : [];
          const showChangeRole = canManage && !isSelf && options.length > 0;
          const showKick =
            canManage && !isSelf && actorRole ? canKickRole(actorRole as Role, member.role) : false;
          const busy = busyId === member._id;

          return (
            <Card key={member._id} style={styles.card}>
              <View style={styles.row}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {member.name?.charAt(0)?.toUpperCase() ?? 'U'}
                    </Text>
                  </View>
                )}
                <View style={styles.info}>
                  <Text style={styles.name} numberOfLines={1}>
                    {member.name}
                    {isSelf ? <Text style={styles.you}> (You)</Text> : null}
                  </Text>
                  <Text style={styles.email} numberOfLines={1}>
                    {member.email}
                  </Text>
                </View>
                <Badge label={roleLabel(member.role)} color={roleColor(member.role)} />
              </View>

              {showChangeRole || showKick ? (
                <View style={styles.actions}>
                  {showChangeRole ? (
                    <Pressable
                      onPress={() => openRoleModal(member)}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.actionButton,
                        styles.roleButton,
                        (pressed || busy) && styles.pressed,
                      ]}>
                      <Ionicons name="swap-horizontal-outline" size={15} color={colors.primary} />
                      <Text style={styles.roleButtonText}>Change Role</Text>
                    </Pressable>
                  ) : null}
                  {showKick ? (
                    <Pressable
                      onPress={() => openKickModal(member)}
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.actionButton,
                        styles.kickButton,
                        (pressed || busy) && styles.pressed,
                      ]}>
                      <Ionicons name="person-remove-outline" size={15} color={colors.destructive} />
                      <Text style={styles.kickButtonText}>LAY-OFF</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        })
      )}

      {/* Change Role modal */}
      <Modal
        visible={!!roleTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setRoleTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Change Role</Text>
            <Text style={styles.modalSubtitle}>{roleTarget?.name}</Text>

            {(actorRole && roleTarget
              ? assignableRoles(actorRole as Role, roleTarget.role)
              : []
            ).map((option) => {
              const active = selectedRole === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedRole(option);
                    setModalError('');
                  }}
                  style={({ pressed }) => [
                    styles.roleOption,
                    active && styles.roleOptionActive,
                    pressed && styles.pressed,
                  ]}>
                  <Badge label={roleLabel(option)} color={roleColor(option)} />
                  {active ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  ) : null}
                </Pressable>
              );
            })}

            {modalError ? <Text style={styles.modalError}>{modalError}</Text> : null}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setRoleTarget(null)}
                style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmRoleChange}
                disabled={!selectedRole || busyId === roleTarget?._id}
                style={({ pressed }) => [
                  styles.modalConfirm,
                  (!selectedRole || busyId === roleTarget?._id) && styles.modalDisabled,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.modalConfirmText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Kick modal */}
      <Modal
        visible={!!kickTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setKickTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Remove Member</Text>
            <Text style={styles.modalSubtitle}>
              {kickTarget?.name} will lose access immediately. This reason is shown to them.
            </Text>
            <TextField
              label="Reason (required)"
              value={kickMessage}
              onChangeText={(text) => {
                setKickMessage(text);
                if (modalError) setModalError('');
              }}
              placeholder="e.g. Repeated policy violations"
              multiline
            />

            {modalError ? <Text style={styles.modalError}>{modalError}</Text> : null}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setKickTarget(null)}
                style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={confirmKick}
                disabled={kickMessage.trim().length < 3 || busyId === kickTarget?._id}
                style={({ pressed }) => [
                  styles.modalDanger,
                  (kickMessage.trim().length < 3 || busyId === kickTarget?._id) &&
                    styles.modalDisabled,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.modalConfirmText}>LAY-OFF</Text>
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
    summaryCard: {
      marginBottom: 16,
      gap: 14,
    },
    summaryHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    summaryIcon: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: `${c.primary}1a`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryInfo: {
      flex: 1,
    },
    summaryLabel: {
      fontSize: 12,
      color: c.textMuted,
    },
    summaryName: {
      fontSize: 16,
      fontWeight: '700',
      color: c.text,
    },
    invitePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: c.surfaceAlt,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    inviteCode: {
      flex: 1,
      color: c.text,
      fontSize: 16,
      fontWeight: '700',
      letterSpacing: 2,
    },
    slotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    slot: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
    },
    slotLabel: {
      fontSize: 12,
      color: c.textMuted,
    },
    slotValue: {
      fontSize: 15,
      fontWeight: '700',
      color: c.text,
    },
    slotDivider: {
      width: StyleSheet.hairlineWidth,
      height: 28,
      backgroundColor: c.border,
    },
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
    info: {
      flex: 1,
    },
    name: {
      fontSize: 15,
      fontWeight: '600',
      color: c.text,
    },
    you: {
      fontSize: 13,
      fontWeight: '500',
      color: c.textMuted,
    },
    email: {
      fontSize: 13,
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
    roleButton: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.primary,
    },
    roleButtonText: {
      color: c.primary,
      fontSize: 14,
      fontWeight: '600',
    },
    kickButton: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.destructive,
    },
    kickButtonText: {
      color: c.destructive,
      fontSize: 14,
      fontWeight: '600',
    },
    pressed: {
      opacity: 0.8,
    },
    mutedCenter: {
      textAlign: 'center',
      color: c.textMuted,
      paddingVertical: 20,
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
    roleOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginBottom: 10,
    },
    roleOptionActive: {
      borderColor: c.primary,
      backgroundColor: `${c.primary}0f`,
    },
    modalError: {
      color: c.destructive,
      fontSize: 13,
      marginBottom: 12,
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 6,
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
      backgroundColor: c.primary,
      paddingVertical: 13,
    },
    modalDanger: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
      backgroundColor: c.destructive,
      paddingVertical: 13,
    },
    modalDisabled: {
      opacity: 0.5,
    },
    modalConfirmText: {
      color: '#ffffff',
      fontSize: 15,
      fontWeight: '600',
    },
  });
