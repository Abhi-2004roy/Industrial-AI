import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { Card, PrimaryButton, SectionTitle, TextField } from '@/components/ui/primitives';
import type { Palette } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { ApiError, authApi, companiesApi } from '@/services/api';

export default function SettingsScreen() {
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, signOut, refreshUser } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [twoFactor, setTwoFactor] = useState(false);

  const isCeo = user?.role === 'CEO';
  const companyName = user?.company?.name ?? '';

  // Delete-account confirmation modal.
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Delete-company confirmation modal (CEO only).
  const [companyModalVisible, setCompanyModalVisible] = useState(false);
  const [confirmNameInput, setConfirmNameInput] = useState('');
  const [alsoDeleteAccounts, setAlsoDeleteAccounts] = useState(false);
  const [deletingCompany, setDeletingCompany] = useState(false);
  const [companyError, setCompanyError] = useState('');

  const nameMatches =
    companyName.trim().length > 0 &&
    confirmNameInput.trim().toLowerCase() === companyName.trim().toLowerCase();

  const onToggleDarkMode = () => {
    Haptics.selectionAsync();
    toggleTheme();
  };

  const onSave = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Settings saved', 'Your preferences have been updated.');
  };

  const openAccountModal = () => setAccountModalVisible(true);

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await authApi.deleteAccount();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAccountModalVisible(false);
      // Clearing the session makes the root Stack.Protected guard redirect to /login.
      await signOut();
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Could not delete your account. Please try again.';
      Alert.alert('Delete Account', message);
    } finally {
      setDeletingAccount(false);
    }
  };

  const openCompanyModal = () => {
    setConfirmNameInput('');
    setAlsoDeleteAccounts(false);
    setCompanyError('');
    setCompanyModalVisible(true);
  };

  const handleDeleteCompany = async () => {
    if (!nameMatches) return;
    setDeletingCompany(true);
    setCompanyError('');
    try {
      const result = await companiesApi.deleteCompany(confirmNameInput.trim(), alsoDeleteAccounts);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCompanyModalVisible(false);
      if (result.deletedAccounts) {
        // Session cleared → root guard redirects to /login.
        await signOut();
      } else {
        // Account kept but company-less (approvalStatus NONE) → guard → pending-approval.
        await refreshUser();
      }
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Could not delete the company. Please try again.';
      setCompanyError(message);
    } finally {
      setDeletingCompany(false);
    }
  };

  return (
    <Screen title="Settings" subtitle="Manage your account and application preferences.">
      <SectionTitle>Appearance</SectionTitle>
      <Card>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchLabel}>Dark Mode</Text>
            <Text style={styles.switchHint}>
              {isDark ? 'Using the dark theme' : 'Using the light theme'}
            </Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={onToggleDarkMode}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
      </Card>

      <SectionTitle>Account Settings</SectionTitle>
      <Card>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchLabel}>Email Notifications</Text>
            <Text style={styles.switchHint}>Receive email updates</Text>
          </View>
          <Switch
            value={emailNotifications}
            onValueChange={setEmailNotifications}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>

        <TextField label="Language" value="English" editable={false} />

        <PrimaryButton label="Save Changes" icon="save-outline" onPress={onSave} />
      </Card>

      <SectionTitle>Security</SectionTitle>
      <Card>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchLabel}>Two-Factor Authentication</Text>
            <Text style={styles.switchHint}>Add an extra layer of security</Text>
          </View>
          <Switch
            value={twoFactor}
            onValueChange={setTwoFactor}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>

        <View style={styles.divider} />

        <PrimaryButton
          label="Delete Account"
          variant="danger"
          icon="trash-outline"
          onPress={openAccountModal}
        />
      </Card>

      {isCeo ? (
        <>
          <SectionTitle>Danger Zone</SectionTitle>
          <Card style={styles.dangerCard}>
            <Text style={styles.dangerTitle}>Delete Company</Text>
            <Text style={styles.dangerText}>
              Permanently delete “{companyName || 'your company'}” and all of its documents. This
              action cannot be undone.
            </Text>
            <PrimaryButton
              label="Delete Company"
              variant="danger"
              icon="business-outline"
              onPress={openCompanyModal}
            />
          </Card>
        </>
      ) : null}

      {/* Delete Account confirmation modal */}
      <Modal
        visible={accountModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingAccount) setAccountModalVisible(false);
        }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Account</Text>
            {isCeo ? (
              <Text style={styles.modalText}>
                As CEO, please use “Delete Company” above to delete your company first. Your account
                cannot be deleted on its own while you still own a company.
              </Text>
            ) : (
              <Text style={styles.modalText}>
                This permanently deletes your account and cannot be undone. You will be signed out
                immediately.
              </Text>
            )}
            <View style={styles.modalActions}>
              <PrimaryButton
                label="Cancel"
                variant="ghost"
                onPress={() => setAccountModalVisible(false)}
                disabled={deletingAccount}
                style={styles.modalButton}
              />
              {!isCeo ? (
                <PrimaryButton
                  label="Delete Account"
                  variant="danger"
                  loading={deletingAccount}
                  onPress={handleDeleteAccount}
                  style={styles.modalButton}
                />
              ) : null}
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Company confirmation modal (CEO only) */}
      <Modal
        visible={companyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingCompany) setCompanyModalVisible(false);
        }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Company</Text>
            <Text style={styles.modalText}>
              This permanently deletes “{companyName}” and all of its documents. This action cannot
              be undone.
            </Text>

            <TextField
              label="Type the exact company name to confirm"
              value={confirmNameInput}
              onChangeText={setConfirmNameInput}
              placeholder={companyName}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!deletingCompany}
            />

            <Pressable
              style={styles.checkboxRow}
              onPress={() => setAlsoDeleteAccounts((value) => !value)}
              disabled={deletingCompany}>
              <Ionicons
                name={alsoDeleteAccounts ? 'checkbox' : 'square-outline'}
                size={22}
                color={alsoDeleteAccounts ? colors.destructive : colors.muted}
              />
              <Text style={styles.checkboxLabel}>
                Also permanently delete all company accounts (including mine)
              </Text>
            </Pressable>
            <Text style={styles.checkboxHint}>
              Unticked: all members are removed from the company but keep their accounts (they see a
              “company deleted” notice). Ticked: every account in the company is permanently deleted.
            </Text>

            {companyError ? <Text style={styles.modalError}>{companyError}</Text> : null}

            <View style={styles.modalActions}>
              <PrimaryButton
                label="Cancel"
                variant="ghost"
                onPress={() => setCompanyModalVisible(false)}
                disabled={deletingCompany}
                style={styles.modalButton}
              />
              <PrimaryButton
                label="Confirm Delete"
                variant="danger"
                loading={deletingCompany}
                disabled={!nameMatches}
                onPress={handleDeleteCompany}
                style={styles.modalButton}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const createStyles = (c: Palette) =>
  StyleSheet.create({
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      marginBottom: 14,
    },
    switchText: {
      flex: 1,
    },
    switchLabel: {
      fontSize: 15,
      fontWeight: '600',
      color: c.text,
    },
    switchHint: {
      fontSize: 13,
      color: c.textMuted,
      marginTop: 2,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.border,
      marginBottom: 14,
    },
    dangerCard: {
      borderColor: c.destructive,
      borderWidth: StyleSheet.hairlineWidth,
    },
    dangerTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: c.destructive,
      marginBottom: 6,
    },
    dangerText: {
      fontSize: 13,
      color: c.textMuted,
      marginBottom: 14,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    modalCard: {
      width: '100%',
      maxWidth: 460,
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
      marginBottom: 10,
    },
    modalText: {
      fontSize: 14,
      color: c.textMuted,
      marginBottom: 16,
      lineHeight: 20,
    },
    checkboxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 6,
    },
    checkboxLabel: {
      flex: 1,
      fontSize: 14,
      fontWeight: '500',
      color: c.text,
    },
    checkboxHint: {
      fontSize: 12,
      color: c.textMuted,
      marginBottom: 16,
      lineHeight: 17,
    },
    modalError: {
      fontSize: 13,
      color: c.destructive,
      marginBottom: 12,
    },
    modalActions: {
      flexDirection: 'row',
      gap: 12,
    },
    modalButton: {
      flex: 1,
    },
  });
