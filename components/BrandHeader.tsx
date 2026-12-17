import { Image, Text, View } from 'react-native';
import images from '@/constants/images';

/**
 * Shared SubsDue logo and wordmark lockup for authentication headers.
 */
const BrandHeader = () => {
    return (
        <View className="auth-logo-wrap">
            <Image
                source={images.logo}
                className="auth-logo-image"
                accessibilityLabel="SubsDue logo"
                resizeMode="contain"
            />
            <View>
                <Text className="auth-wordmark">SubsDue</Text>
                <Text className="auth-wordmark-sub">SUBSCRIPTIONS</Text>
            </View>
        </View>
    );
};

export default BrandHeader;
