import { Tabs, router } from 'expo-router';
import { useEffect } from 'react';

/**
 * Today, History and Insights stay alive next to each other, so moving between them only
 * swaps what is shown. Each screen draws its own tab bar.
 */
export default function TabsLayout() {
  useEffect(() => {
    // Gets the other two ready while Today is being read.
    const timers = [
      setTimeout(() => router.prefetch('/history'), 2500),
      setTimeout(() => router.prefetch('/statistics'), 4000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        freezeOnBlur: true,
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
      tabBar={() => null}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="statistics" />
    </Tabs>
  );
}
