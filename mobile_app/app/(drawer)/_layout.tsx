import { Ionicons } from '@expo/vector-icons';
import {
  DrawerContentScrollView,
  type DrawerContentComponentProps,
} from '@react-navigation/drawer';
import * as Haptics from 'expo-haptics';
import { usePathname } from 'expo-router';
import { Drawer } from 'expo-router/drawer';
import { useEffect, useMemo } from 'react';
import { AppState, Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { TopToastProvider, useTopToast } from '@/components/ui/TopToastBanner';
import { Badge } from '@/components/ui/primitives';
import { DRAWER_ITEMS } from '@/constants/navigation';
import { canUploadDocuments, canViewAnalytics, roleColor, roleLabel } from '@/constants/roles';
import type { Palette } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { notificationsApi, resolveAssetUrl } from '@/services/api';

/**
 * Custom scrollable drawer menu: brand header, the same left-sidebar sections as
 * the web client (`client/src/components/navigation/Sidebar.jsx`), the logged-in
 * user's name/email, a light/dark quick toggle and a Logout button that clears
 * SecureStore.
 */
function CustomDrawerContent(props: DrawerContentComponentProps) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const avatarUri = resolveAssetUrl(user?.avatar);

  const companyName = user?.company?.name ?? '';
  const inviteCode = user?.company?.inviteCode ?? '';
  const role = user?.role;

  const isActive = (name: string) => pathname === (name === 'index' ? '/' : `/${name}`);

  // Hide menu items the backend would reject for this role.
  const visibleItems = DRAWER_ITEMS.filter((item) => {
    if (item.name === 'upload') return canUploadDocuments(role);
    if (item.name === 'analytics') return canViewAnalytics(role);
    return true;
  });

  const onNavigate = (name: string) => {
    Haptics.selectionAsync();
    props.navigation.navigate(name);
  };

  const onToggleTheme = () => {
    Haptics.selectionAsync();
    toggleTheme();
  };

  const onShareInvite = async () => {
    if (!inviteCode) return;
    await Haptics.selectionAsync();
    try {
      await Share.share({
        message: `Join ${companyName || 'our company'} on Industrial AI with invite code: ${inviteCode}`,
      });
    } catch {
      // User dismissed the share sheet — nothing to do.
    }
  };

  const onLogout = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    props.navigation.closeDrawer();
    await signOut();
  };

  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={styles.drawerContent}
      style={styles.drawer}>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>IAI</Text>
        </View>
        <View>
          <Text style={styles.brandTitle}>Industrial AI</Text>
          <Text style={styles.brandSubtitle}>Knowledge Hub</Text>
        </View>
      </View>

      {user ? (
        <View style={styles.companyBlock}>
          <View style={styles.companyRow}>
            <Ionicons name="business-outline" size={15} color={colors.sidebarText} />
            <Text style={styles.companyName} numberOfLines={1}>
              {companyName || 'No company'}
            </Text>
            <Badge label={roleLabel(role)} color={roleColor(role)} />
          </View>
          {inviteCode ? (
            <Pressable
              onPress={onShareInvite}
              style={({ pressed }) => [styles.invitePill, pressed && styles.invitePillPressed]}>
              <Ionicons name="key-outline" size={14} color="#ffffff" />
              <Text style={styles.inviteCode}>{inviteCode}</Text>
              <Ionicons name="share-social-outline" size={14} color={colors.sidebarText} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.nav}>
        {visibleItems.map((item) => {
          const active = isActive(item.name);
          return (
            <Pressable
              key={item.name}
              onPress={() => onNavigate(item.name)}
              style={({ pressed }) => [
                styles.navItem,
                active && styles.navItemActive,
                pressed && !active && styles.navItemPressed,
              ]}>
              <Ionicons
                name={item.icon}
                size={20}
                color={active ? '#ffffff' : colors.sidebarText}
              />
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.footer}>
        <View style={styles.userRow}>
          <View style={styles.avatar}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{user?.name?.charAt(0)?.toUpperCase() ?? 'U'}</Text>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.name ?? 'User'}
            </Text>
            <Text style={styles.userEmail} numberOfLines={1}>
              {user?.email ?? ''}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={onToggleTheme}
          style={({ pressed }) => [styles.themeToggle, pressed && styles.themeTogglePressed]}>
          <Ionicons
            name={isDark ? 'sunny-outline' : 'moon-outline'}
            size={18}
            color={colors.sidebarText}
          />
          <Text style={styles.themeToggleText}>{isDark ? 'Light Mode' : 'Dark Mode'}</Text>
        </Pressable>

        <Pressable
          onPress={onLogout}
          style={({ pressed }) => [styles.logout, pressed && styles.logoutPressed]}>
          <Ionicons name="log-out-outline" size={20} color="#fecaca" />
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </View>
    </DrawerContentScrollView>
  );
}

function DocumentNotificationWatcher() {
  const { user } = useAuth();
  const pathname = usePathname();
  const { showDocumentToast, checkAndMarkDocument } = useTopToast();

  useEffect(() => {
    if (!user || user.approvalStatus !== 'APPROVED') return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await notificationsApi.list();
        if (cancelled) return;
        const newest = res.items?.[0];
        if (newest && checkAndMarkDocument(newest.id, newest.createdAt)) {
          showDocumentToast(newest.documentTitle);
        }
      } catch {
        // Silent background poll — ignore transient network errors.
      }
    };

    poll();
    const interval = setInterval(poll, 20_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') poll();
    });

    return () => {
      cancelled = true;
      clearInterval(interval);
      sub.remove();
    };
  }, [user, pathname, showDocumentToast, checkAndMarkDocument]);

  return null;
}

export default function DrawerLayout() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <TopToastProvider>
        <DocumentNotificationWatcher />
        <Drawer
          drawerContent={(props) => <CustomDrawerContent {...props} />}
          screenOptions={{
            headerTitle: 'Industrial AI',
            headerTitleAlign: 'left',
            headerStyle: { backgroundColor: colors.primaryDark },
            headerTintColor: '#ffffff',
            headerTitleStyle: { fontWeight: '700' },
            headerShadowVisible: false,
            drawerStyle: { backgroundColor: colors.sidebar, width: 288 },
            drawerType: 'front',
          }}>
          <Drawer.Screen name="index" />
          <Drawer.Screen name="documents" />
          <Drawer.Screen name="upload" />
          <Drawer.Screen name="ai-chat" />
          <Drawer.Screen name="analytics" />
          <Drawer.Screen name="notifications" />
          <Drawer.Screen name="users" />
          <Drawer.Screen name="settings" />
          <Drawer.Screen name="profile" />
        </Drawer>
      </TopToastProvider>
    </GestureHandlerRootView>
  );
}

const createStyles = (c: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    drawer: {
      backgroundColor: c.sidebar,
    },
    drawerContent: {
      flexGrow: 1,
      backgroundColor: c.sidebar,
      paddingBottom: 16,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 20,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.sidebarHover,
    },
    logo: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logoText: {
      color: '#ffffff',
      fontWeight: '700',
      fontSize: 15,
    },
    brandTitle: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: '700',
    },
    brandSubtitle: {
      color: c.sidebarText,
      fontSize: 12,
    },
    companyBlock: {
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 16,
      gap: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.sidebarHover,
    },
    companyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    companyName: {
      flex: 1,
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '600',
    },
    invitePill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      backgroundColor: c.sidebarActive,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    invitePillPressed: {
      opacity: 0.85,
    },
    inviteCode: {
      flex: 1,
      color: '#ffffff',
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: 1.5,
    },
    nav: {
      paddingHorizontal: 12,
      paddingTop: 12,
      gap: 4,
    },
    navItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 10,
    },
    navItemActive: {
      backgroundColor: c.sidebarActive,
    },
    navItemPressed: {
      backgroundColor: c.sidebarHover,
    },
    navLabel: {
      color: c.sidebarText,
      fontSize: 15,
      fontWeight: '500',
    },
    navLabelActive: {
      color: '#ffffff',
      fontWeight: '600',
    },
    footer: {
      marginTop: 'auto',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.sidebarHover,
      paddingHorizontal: 16,
      paddingVertical: 16,
      gap: 14,
    },
    userRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImage: {
      width: 40,
      height: 40,
      borderRadius: 20,
    },
    avatarText: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: '700',
    },
    userInfo: {
      flex: 1,
    },
    userName: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '600',
    },
    userEmail: {
      color: c.sidebarText,
      fontSize: 12,
    },
    themeToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.sidebarHover,
      backgroundColor: c.sidebarHover,
      paddingVertical: 10,
    },
    themeTogglePressed: {
      opacity: 0.85,
    },
    themeToggleText: {
      color: c.sidebarText,
      fontSize: 14,
      fontWeight: '600',
    },
    logout: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: '#7f1d1d',
      backgroundColor: '#450a0a',
      paddingVertical: 12,
    },
    logoutPressed: {
      opacity: 0.85,
    },
    logoutText: {
      color: '#fecaca',
      fontSize: 15,
      fontWeight: '600',
    },
  });
