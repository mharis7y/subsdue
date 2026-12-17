import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import images from '@/constants/images';
import { colors } from '@/constants/theme';

interface AnimatedSplashProps {
    onFinish: () => void;
}

/**
 * Branded SubsDue splash overlay. Matches the native splash (cream background,
 * centered logo) so the hand-off is seamless, then animates the wordmark in
 * and fades out to reveal the app.
 */
const AnimatedSplash = ({ onFinish }: AnimatedSplashProps) => {
    const logoScale = useRef(new Animated.Value(0.85)).current;
    const logoOpacity = useRef(new Animated.Value(0)).current;
    const textOpacity = useRef(new Animated.Value(0)).current;
    const textShift = useRef(new Animated.Value(12)).current;
    const overlayOpacity = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        const animation = Animated.sequence([
            Animated.parallel([
                Animated.spring(logoScale, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }),
                Animated.timing(logoOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
            ]),
            Animated.parallel([
                Animated.timing(textOpacity, {
                    toValue: 1,
                    duration: 350,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.timing(textShift, {
                    toValue: 0,
                    duration: 350,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
            ]),
            Animated.delay(700),
            Animated.timing(overlayOpacity, { toValue: 0, duration: 350, useNativeDriver: true }),
        ]);

        animation.start(({ finished }) => {
            if (finished) onFinish();
        });

        return () => animation.stop();
    }, [logoScale, logoOpacity, textOpacity, textShift, overlayOpacity, onFinish]);

    return (
        <Animated.View
            style={[styles.overlay, { opacity: overlayOpacity }]}
            pointerEvents="auto"
            accessibilityLabel="SubsDue splash screen"
        >
            <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }] }}>
                <Image
                    source={images.logoTransparent}
                    style={styles.logo}
                    resizeMode="contain"
                    accessibilityLabel="SubsDue logo"
                />
            </Animated.View>
            <Animated.View
                style={[styles.textBlock, { opacity: textOpacity, transform: [{ translateY: textShift }] }]}
            >
                <Text className="auth-wordmark">SubsDue</Text>
                <Text className="auth-wordmark-sub">Subscriptions</Text>
            </Animated.View>
            <View style={styles.accentBar} />
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFill,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
    },
    logo: {
        width: 200,
        height: 200,
    },
    textBlock: {
        alignItems: 'center',
        marginTop: 8,
    },
    accentBar: {
        position: 'absolute',
        bottom: 56,
        width: 48,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.accent,
    },
});

export default AnimatedSplash;
