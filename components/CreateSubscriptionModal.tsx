import {
    Image,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import {
    CATEGORY_COLORS,
    findPlatformById,
    OTHER_PLATFORM_ID,
    resolvePlatformIcon,
    SUBSCRIPTION_CATALOG,
    SUBSCRIPTION_CATEGORIES,
} from '@/constants/catalog';
import images from '@/constants/images';
import { colors } from '@/constants/theme';
import {
    calculateRenewalDate,
    formatDateInput,
    parseDateInput,
} from '@/lib/utils';

interface CreateSubscriptionModalProps {
    visible: boolean;
    initialSubscription?: Subscription | null;
    onClose: () => void;
    onSubmit: (subscription: Subscription, isEdit: boolean) => void;
}

const TRIAL_DAY_PRESETS = [7, 14, 30] as const;

const getTodayFormatted = (): string => dayjs().format('MM/DD/YYYY');

const CreateSubscriptionModal = ({
    visible,
    initialSubscription = null,
    onClose,
    onSubmit,
}: CreateSubscriptionModalProps) => {
    const isEditMode = Boolean(initialSubscription);

    const [platformSearch, setPlatformSearch] = useState('');
    const [selectedPlatformId, setSelectedPlatformId] = useState<string>('netflix');
    const [customName, setCustomName] = useState('');
    const [price, setPrice] = useState('');
    const [billing, setBilling] = useState<SubscriptionBilling>('Monthly');
    const [category, setCategory] = useState<SubscriptionCategory>('Other');
    const [isTrial, setIsTrial] = useState(false);
    const [trialDays, setTrialDays] = useState('7');
    const [startDateInput, setStartDateInput] = useState(getTodayFormatted);

    useEffect(() => {
        if (!visible) return;
        setPlatformSearch('');

        if (initialSubscription) {
            const matchedPlatform = findPlatformById(initialSubscription.platformId);
            if (matchedPlatform) {
                setSelectedPlatformId(matchedPlatform.id);
                setCustomName('');
                setCategory(matchedPlatform.category);
            } else {
                setSelectedPlatformId(OTHER_PLATFORM_ID);
                setCustomName(initialSubscription.name);
                setCategory(initialSubscription.category || 'Other');
            }
            setPrice(String(initialSubscription.price));
            setBilling(initialSubscription.billing === 'Yearly' ? 'Yearly' : 'Monthly');
            setIsTrial(Boolean(initialSubscription.isTrial));
            setTrialDays(String(initialSubscription.trialDays ?? 7));
            const parsedStart = dayjs(initialSubscription.startDate);
            setStartDateInput(
                parsedStart.isValid() ? parsedStart.format('MM/DD/YYYY') : getTodayFormatted()
            );
        } else {
            setSelectedPlatformId('netflix');
            setCustomName('');
            setPrice('');
            setBilling('Monthly');
            setCategory('Entertainment');
            setIsTrial(false);
            setTrialDays('7');
            setStartDateInput(getTodayFormatted());
        }
    }, [visible, initialSubscription]);

    const isOther = selectedPlatformId === OTHER_PLATFORM_ID;
    const selectedPlatform = useMemo(
        () => findPlatformById(selectedPlatformId),
        [selectedPlatformId]
    );

    const filteredPlatforms = useMemo(() => {
        const query = platformSearch.trim().toLowerCase();
        if (!query) return SUBSCRIPTION_CATALOG;
        return SUBSCRIPTION_CATALOG.filter(
            (p) =>
                p.name.toLowerCase().includes(query) ||
                p.category.toLowerCase().includes(query)
        );
    }, [platformSearch]);

    const parsedStartDateIso = useMemo(
        () => parseDateInput(startDateInput),
        [startDateInput]
    );

    const parsedPrice = useMemo(() => {
        const trimmed = price.trim();
        if (!trimmed || !/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
        const num = Number(trimmed);
        return Number.isFinite(num) && num > 0 ? num : null;
    }, [price]);

    const parsedTrialDays = useMemo(() => {
        if (!isTrial) return undefined;
        const trimmed = trialDays.trim();
        if (!/^\d+$/.test(trimmed)) return null;
        const num = Number.parseInt(trimmed, 10);
        return num >= 1 && num <= 365 ? num : null;
    }, [isTrial, trialDays]);

    const computedRenewalIso = useMemo(() => {
        if (!parsedStartDateIso) return null;
        if (isTrial && !parsedTrialDays) return null;
        return calculateRenewalDate(
            parsedStartDateIso,
            billing,
            isTrial,
            parsedTrialDays ?? undefined
        );
    }, [parsedStartDateIso, billing, isTrial, parsedTrialDays]);

    const resolvedName = isOther ? customName.trim() : selectedPlatform?.name ?? '';
    const resolvedCategory: SubscriptionCategory = isOther
        ? category
        : selectedPlatform?.category ?? 'Other';

    const isValidForm =
        resolvedName.length > 0 &&
        parsedPrice !== null &&
        parsedStartDateIso !== null &&
        (!isTrial || parsedTrialDays !== null);

    const handleSelectPlatform = (id: string) => {
        setSelectedPlatformId(id);
        const found = findPlatformById(id);
        if (found) {
            setCategory(found.category);
        }
    };

    const handleSubmit = () => {
        if (!isValidForm || parsedPrice === null || !parsedStartDateIso || !computedRenewalIso) {
            return;
        }

        const icon = isOther ? images.logo : resolvePlatformIcon(selectedPlatformId);
        const cardColor = isOther
            ? CATEGORY_COLORS[resolvedCategory]
            : selectedPlatform?.color ?? CATEGORY_COLORS[resolvedCategory];

        const payload: Subscription = {
            id: initialSubscription?.id ?? `sub-${Date.now()}`,
            platformId: isOther ? OTHER_PLATFORM_ID : selectedPlatformId,
            name: resolvedName,
            price: parsedPrice,
            billing,
            frequency: billing,
            category: resolvedCategory,
            status: initialSubscription?.status ?? 'active',
            startDate: parsedStartDateIso,
            renewalDate:
                initialSubscription?.status === 'cancelled'
                    ? initialSubscription.renewalDate
                    : computedRenewalIso,
            isTrial,
            trialDays: isTrial ? (parsedTrialDays ?? undefined) : undefined,
            icon,
            color: cardColor,
        };

        onSubmit(payload, isEditMode);
        onClose();
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                className="flex-1"
                keyboardVerticalOffset={0}
            >
                <Pressable className="modal-overlay" onPress={onClose}>
                    <Pressable
                        className="modal-container"
                        onPress={(e) => e.stopPropagation()}
                    >
                        <View className="modal-header">
                            <Text className="modal-title">
                                {isEditMode ? 'Edit Subscription' : 'New Subscription'}
                            </Text>
                            <Pressable
                                className="modal-close"
                                accessibilityRole="button"
                                accessibilityLabel="Close modal"
                                onPress={onClose}
                            >
                                <Text className="modal-close-text">✕</Text>
                            </Pressable>
                        </View>

                        <ScrollView
                            className="p-5"
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            contentContainerStyle={{ gap: 18, paddingBottom: 32 }}
                        >
                            {/* Platform Selector */}
                            <View className="auth-field">
                                <Text className="auth-label">Platform</Text>
                                <TextInput
                                    className="auth-input"
                                    placeholder="Filter platforms (e.g. Netflix, ChatGPT)..."
                                    placeholderTextColor={colors.mutedForeground}
                                    value={platformSearch}
                                    onChangeText={setPlatformSearch}
                                />

                                <View className="modal-platform-grid">
                                    {filteredPlatforms.map((platform) => {
                                        const active = selectedPlatformId === platform.id;
                                        return (
                                            <Pressable
                                                key={platform.id}
                                                onPress={() => handleSelectPlatform(platform.id)}
                                                className={clsx(
                                                    'modal-platform-chip',
                                                    active && 'modal-platform-chip-active'
                                                )}
                                            >
                                                <Image
                                                    source={platform.icon}
                                                    className="modal-platform-icon"
                                                    resizeMode="contain"
                                                />
                                                <Text className="modal-platform-name">
                                                    {platform.name}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}

                                    <Pressable
                                        onPress={() => handleSelectPlatform(OTHER_PLATFORM_ID)}
                                        className={clsx(
                                            'modal-platform-chip',
                                            isOther && 'modal-platform-chip-active'
                                        )}
                                    >
                                        <Image
                                            source={images.logo}
                                            className="modal-platform-icon"
                                            resizeMode="contain"
                                        />
                                        <Text className="modal-platform-name">Other</Text>
                                    </Pressable>
                                </View>
                            </View>

                            {/* Selected Premade Platform Summary OR Custom Platform Fields */}
                            {!isOther && selectedPlatform ? (
                                <View className="modal-selected-banner">
                                    <View className="modal-selected-icon-box">
                                        <Image
                                            source={selectedPlatform.icon}
                                            className="modal-selected-icon"
                                            resizeMode="contain"
                                        />
                                    </View>
                                    <View className="modal-selected-meta">
                                        <Text className="modal-selected-name">
                                            {selectedPlatform.name}
                                        </Text>
                                        <Text className="modal-selected-cat">
                                            Category: {selectedPlatform.category}
                                        </Text>
                                    </View>
                                </View>
                            ) : (
                                <>
                                    <View className="auth-field">
                                        <Text className="auth-label">Custom Platform Name</Text>
                                        <TextInput
                                            className="auth-input"
                                            placeholder="Enter platform name"
                                            placeholderTextColor={colors.mutedForeground}
                                            value={customName}
                                            onChangeText={setCustomName}
                                        />
                                    </View>

                                    <View className="auth-field">
                                        <Text className="auth-label">Category</Text>
                                        <View className="category-scroll">
                                            {SUBSCRIPTION_CATEGORIES.map((cat) => (
                                                <Pressable
                                                    key={cat}
                                                    className={clsx(
                                                        'category-chip',
                                                        category === cat && 'category-chip-active'
                                                    )}
                                                    onPress={() => setCategory(cat)}
                                                >
                                                    <Text
                                                        className={clsx(
                                                            'category-chip-text',
                                                            category === cat &&
                                                                'category-chip-text-active'
                                                        )}
                                                    >
                                                        {cat}
                                                    </Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                    </View>
                                </>
                            )}

                            {/* Free Trial Checkbox */}
                            <Pressable
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: isTrial }}
                                onPress={() => setIsTrial((prev) => !prev)}
                                className="modal-checkbox-row"
                            >
                                <View
                                    className={clsx(
                                        'modal-checkbox-box',
                                        isTrial && 'modal-checkbox-box-checked'
                                    )}
                                >
                                    {isTrial && (
                                        <Ionicons
                                            name="checkmark"
                                            size={15}
                                            color={colors.primary}
                                        />
                                    )}
                                </View>
                                <View className="modal-checkbox-copy">
                                    <Text className="modal-checkbox-label">Free trial</Text>
                                    <Text className="modal-checkbox-sub">
                                        Track trial duration days before billing begins
                                    </Text>
                                </View>
                            </Pressable>

                            {/* Price (USD) */}
                            <View className="auth-field">
                                <Text className="auth-label">
                                    {isTrial ? 'Price after trial (USD)' : 'Price (USD)'}
                                </Text>
                                <TextInput
                                    className="auth-input"
                                    placeholder="$0.00"
                                    placeholderTextColor={colors.mutedForeground}
                                    value={price}
                                    onChangeText={setPrice}
                                    keyboardType="decimal-pad"
                                />
                            </View>

                            {/* Billing Frequency */}
                            <View className="auth-field">
                                <Text className="auth-label">Frequency</Text>
                                <View className="picker-row">
                                    {(['Monthly', 'Yearly'] as SubscriptionBilling[]).map((opt) => (
                                        <Pressable
                                            key={opt}
                                            className={clsx(
                                                'picker-option',
                                                billing === opt && 'picker-option-active'
                                            )}
                                            onPress={() => setBilling(opt)}
                                        >
                                            <Text
                                                className={clsx(
                                                    'picker-option-text',
                                                    billing === opt && 'picker-option-text-active'
                                                )}
                                            >
                                                {opt}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            </View>

                            {/* Trial Duration Days (shown when isTrial is checked) */}
                            {isTrial && (
                                <View className="auth-field">
                                    <Text className="auth-label">Trial Duration (days)</Text>
                                    <View className="modal-trial-presets">
                                        {TRIAL_DAY_PRESETS.map((days) => {
                                            const active = trialDays === String(days);
                                            return (
                                                <Pressable
                                                    key={days}
                                                    onPress={() => setTrialDays(String(days))}
                                                    className={clsx(
                                                        'modal-preset-chip',
                                                        active && 'modal-preset-chip-active'
                                                    )}
                                                >
                                                    <Text
                                                        className={clsx(
                                                            'modal-preset-text',
                                                            active && 'modal-preset-text-active'
                                                        )}
                                                    >
                                                        {days} days
                                                    </Text>
                                                </Pressable>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        className="auth-input"
                                        placeholder="Enter number of days (e.g. 14)"
                                        placeholderTextColor={colors.mutedForeground}
                                        value={trialDays}
                                        onChangeText={(text) =>
                                            setTrialDays(text.replace(/\D/g, '').slice(0, 3))
                                        }
                                        keyboardType="number-pad"
                                    />
                                </View>
                            )}

                            {/* Starting Date */}
                            <View className="auth-field">
                                <Text className="auth-label">Starting Date</Text>
                                <TextInput
                                    className="auth-input"
                                    placeholder="MM/DD/YYYY"
                                    placeholderTextColor={colors.mutedForeground}
                                    value={startDateInput}
                                    onChangeText={(text) => setStartDateInput(formatDateInput(text))}
                                    keyboardType="number-pad"
                                    maxLength={10}
                                />
                                {startDateInput.length > 0 && !parsedStartDateIso && (
                                    <Text className="auth-error">
                                        Enter a valid date in MM/DD/YYYY format
                                    </Text>
                                )}
                            </View>

                            {/* Computed Renewal / Trial End Date Preview */}
                            {computedRenewalIso && (
                                <View className="modal-date-preview">
                                    <Text className="modal-date-preview-text">
                                        {isTrial
                                            ? `Trial ends on ${dayjs(computedRenewalIso).format('MMMM D, YYYY')}`
                                            : `Next renewal on ${dayjs(computedRenewalIso).format('MMMM D, YYYY')}`}
                                    </Text>
                                </View>
                            )}

                            <Pressable
                                className={clsx(
                                    'auth-button',
                                    !isValidForm && 'auth-button-disabled'
                                )}
                                onPress={handleSubmit}
                                disabled={!isValidForm}
                            >
                                <Text className="auth-button-text">
                                    {isEditMode ? 'Save Changes' : 'Create Subscription'}
                                </Text>
                            </Pressable>
                        </ScrollView>
                    </Pressable>
                </Pressable>
            </KeyboardAvoidingView>
        </Modal>
    );
};

export default CreateSubscriptionModal;
