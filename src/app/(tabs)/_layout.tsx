import { Tabs } from 'expo-router';
import { Icon } from '../../ui/Icon';
import { fonts, useTheme } from '../../ui/theme';

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.secondary,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.separator, borderTopWidth: 0.5, elevation: 0 },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Ride', tabBarIcon: ({ color }) => <Icon name="bike" color={color as string} size={24} /> }} />
      <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: ({ color }) => <Icon name="chart" color={color as string} size={24} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color }) => <Icon name="gear" color={color as string} size={24} /> }} />
    </Tabs>
  );
}
