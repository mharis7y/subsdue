import { View, Text, TouchableOpacity } from 'react-native';

const ListHeading = ({ title, actionLabel = "View all", onPress }: ListHeadingProps) => {
    return (
        <View className="list-head">
            <Text className="list-title">{title}</Text>

            <TouchableOpacity className="list-action" onPress={onPress}>
                <Text className="list-action-text">{actionLabel}</Text>
            </TouchableOpacity>
        </View>
    );
};

export default ListHeading;
