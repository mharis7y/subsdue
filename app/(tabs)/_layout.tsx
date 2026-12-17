import { Tabs, Redirect } from "expo-router";
import { tabs } from "@/constants/data";
import { Image, Keyboard, Platform, View } from "react-native";
import { colors, components } from '@/constants/theme';
import { clsx } from "clsx";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from '@clerk/expo';
import { useEffect, useState } from "react";
import { useOnboardingStore } from "@/lib/onboardingStore";

const tabBar = components.tabBar;

const TabIcon = ({ focused, icon }: TabIconProps) => {
    return (
        <View className="tabs-icon">
            <View className={clsx('tabs-pill', focused && 'tabs-active')}>
                <Image source={icon} resizeMode="contain" className="tabs-glyph" />
            </View>
        </View>
    );
};

const TabLayout = () => {
    const { isSignedIn, isLoaded } = useAuth();
    const { hasSeenOnboarding, isHydrated } = useOnboardingStore();
    const insets = useSafeAreaInsets();
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
    const [restingBottomInset, setRestingBottomInset] = useState<number>(() =>
        Math.min(initialWindowMetrics?.insets.bottom ?? 0, 80)
    );

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
        const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    useEffect(() => {
        // Ignore Android edge-to-edge IME keyboard height when caching navigation bar inset
        if (!isKeyboardVisible && insets.bottom <= 80) {
            setRestingBottomInset(insets.bottom);
        }
    }, [isKeyboardVisible, insets.bottom]);

    // Wait for auth and onboarding persistence to load before rendering anything
    if (!isLoaded || !isHydrated) {
        return null;
    }

    // Redirect unauthenticated users to onboarding on first launch or sign-in thereafter
    if (!isSignedIn) {
        return <Redirect href={hasSeenOnboarding ? "/(auth)/sign-in" : "/onboarding"} />;
    }

    const bottomOffset = Math.max(restingBottomInset, tabBar.horizontalInset);

    return (
        <Tabs
            safeAreaInsets={{ bottom: bottomOffset }}
            screenOptions={{
                headerShown: false,
                tabBarShowLabel: false,
                tabBarHideOnKeyboard: true,
                tabBarStyle: {
                    position: 'absolute',
                    bottom: bottomOffset,
                    height: tabBar.height,
                    maxHeight: tabBar.height,
                    paddingBottom: 0,
                    paddingTop: 0,
                    marginHorizontal: tabBar.horizontalInset,
                    borderRadius: tabBar.radius,
                    backgroundColor: colors.primary,
                    borderTopWidth: 0,
                    elevation: 0,
                },
                tabBarItemStyle: {
                    paddingVertical: tabBar.height / 2 - tabBar.iconFrame / 1.6,
                },
                tabBarIconStyle: {
                    width: tabBar.iconFrame,
                    height: tabBar.iconFrame,
                    alignItems: 'center',
                },
            }}
        >
            {tabs.map((tab) => (
                <Tabs.Screen
                    key={tab.name}
                    name={tab.name}
                    options={{
                        title: tab.title,
                        tabBarIcon: ({ focused }) => (
                            <TabIcon focused={focused} icon={tab.icon} />
                        ),
                    }}
                />
            ))}
        </Tabs>
    );
};

export default TabLayout;
