import type { ImageSourcePropType } from "react-native";
import { icons } from "@/constants/icons";
import images from "@/constants/images";

export const SUBSCRIPTION_CATEGORIES: SubscriptionCategory[] = [
    "Entertainment",
    "AI Tools",
    "Developer Tools",
    "Design",
    "Productivity",
    "Cloud Storage",
    "Other",
];

export const CATEGORY_COLORS: Record<SubscriptionCategory, string> = {
    Entertainment: "#f5b8b8",
    "AI Tools": "#9bb2dc",
    "Developer Tools": "#e8def8",
    Design: "#f5c542",
    Productivity: "#f6eecf",
    "Cloud Storage": "#b8d4e3",
    Other: "#98d7c0",
};

export const OTHER_PLATFORM_ID = "other";

/**
 * Curated catalog of popular subscription platforms.
 * Platforms whose PNG assets are not yet present in `assets/icons/` fall back safely
 * to `images.logo` until the PNG file is added at `logoPath` and imported in `constants/icons.ts`.
 */
export const SUBSCRIPTION_CATALOG: SubscriptionPlatform[] = [
    {
        id: "netflix",
        name: "Netflix",
        category: "Entertainment",
        icon: icons.netflix,
        logoPath: "assets/icons/netflix.png",
        hasCustomLogo: true,
        color: "#f5b8b8",
    },
    {
        id: "amazon-prime",
        name: "Amazon Prime",
        category: "Entertainment",
        // TODO: Add assets/icons/amazon-prime.png, export in constants/icons.ts, and wire icons.amazonPrime here
        icon: images.logo,
        logoPath: "assets/icons/amazon-prime.png",
        hasCustomLogo: false,
        color: "#b8d4e3",
    },
    {
        id: "chatgpt",
        name: "ChatGPT",
        category: "AI Tools",
        icon: icons.openai,
        logoPath: "assets/icons/openai.png",
        hasCustomLogo: true,
        color: "#9bb2dc",
    },
    {
        id: "claude",
        name: "Claude",
        category: "AI Tools",
        icon: icons.claude,
        logoPath: "assets/icons/claude.png",
        hasCustomLogo: true,
        color: "#f2cf4b",
    },
    {
        id: "google-ai-pro",
        name: "Google AI Pro",
        category: "AI Tools",
        // TODO: Add assets/icons/google-ai-pro.png, export in constants/icons.ts, and wire icons.googleAiPro here
        icon: images.logo,
        logoPath: "assets/icons/google-ai-pro.png",
        hasCustomLogo: false,
        color: "#b8d4e3",
    },
    {
        id: "youtube-premium",
        name: "YouTube Premium",
        category: "Entertainment",
        // TODO: Add assets/icons/youtube-premium.png, export in constants/icons.ts, and wire icons.youtubePremium here
        icon: images.logo,
        logoPath: "assets/icons/youtube-premium.png",
        hasCustomLogo: false,
        color: "#f5b8b8",
    },
    {
        id: "spotify",
        name: "Spotify",
        category: "Entertainment",
        icon: icons.spotify,
        logoPath: "assets/icons/spotify.png",
        hasCustomLogo: true,
        color: "#98d7c0",
    },
    {
        id: "disney-plus",
        name: "Disney+",
        category: "Entertainment",
        // TODO: Add assets/icons/disney-plus.png, export in constants/icons.ts, and wire icons.disneyPlus here
        icon: images.logo,
        logoPath: "assets/icons/disney-plus.png",
        hasCustomLogo: false,
        color: "#b8d4e3",
    },
    {
        id: "apple-one",
        name: "Apple One",
        category: "Productivity",
        // TODO: Add assets/icons/apple-one.png, export in constants/icons.ts, and wire icons.appleOne here
        icon: images.logo,
        logoPath: "assets/icons/apple-one.png",
        hasCustomLogo: false,
        color: "#e8def8",
    },
    {
        id: "icloud",
        name: "iCloud+",
        category: "Cloud Storage",
        // TODO: Add assets/icons/icloud.png, export in constants/icons.ts, and wire icons.icloud here
        icon: images.logo,
        logoPath: "assets/icons/icloud.png",
        hasCustomLogo: false,
        color: "#b8d4e3",
    },
    {
        id: "adobe",
        name: "Adobe Creative Cloud",
        category: "Design",
        icon: icons.adobe,
        logoPath: "assets/icons/adobe.png",
        hasCustomLogo: true,
        color: "#f5c542",
    },
    {
        id: "canva",
        name: "Canva",
        category: "Design",
        icon: icons.canva,
        logoPath: "assets/icons/canva.png",
        hasCustomLogo: true,
        color: "#98d7c0",
    },
    {
        id: "figma",
        name: "Figma",
        category: "Design",
        icon: icons.figma,
        logoPath: "assets/icons/figma.png",
        hasCustomLogo: true,
        color: "#e8def8",
    },
    {
        id: "github",
        name: "GitHub Pro",
        category: "Developer Tools",
        icon: icons.github,
        logoPath: "assets/icons/github.png",
        hasCustomLogo: true,
        color: "#e8def8",
    },
    {
        id: "cursor",
        name: "Cursor",
        category: "Developer Tools",
        // TODO: Add assets/icons/cursor.png, export in constants/icons.ts, and wire icons.cursor here
        icon: images.logo,
        logoPath: "assets/icons/cursor.png",
        hasCustomLogo: false,
        color: "#b8d4e3",
    },
    {
        id: "notion",
        name: "Notion",
        category: "Productivity",
        icon: icons.notion,
        logoPath: "assets/icons/notion.png",
        hasCustomLogo: true,
        color: "#f6eecf",
    },
    {
        id: "dropbox",
        name: "Dropbox",
        category: "Cloud Storage",
        icon: icons.dropbox,
        logoPath: "assets/icons/dropbox.png",
        hasCustomLogo: true,
        color: "#b8d4e3",
    },
    {
        id: "medium",
        name: "Medium",
        category: "Entertainment",
        icon: icons.medium,
        logoPath: "assets/icons/medium.png",
        hasCustomLogo: true,
        color: "#98d7c0",
    },
    {
        id: "hulu",
        name: "Hulu",
        category: "Entertainment",
        // TODO: Add assets/icons/hulu.png, export in constants/icons.ts, and wire icons.hulu here
        icon: images.logo,
        logoPath: "assets/icons/hulu.png",
        hasCustomLogo: false,
        color: "#98d7c0",
    },
    {
        id: "linkedin-premium",
        name: "LinkedIn Premium",
        category: "Productivity",
        // TODO: Add assets/icons/linkedin-premium.png, export in constants/icons.ts, and wire icons.linkedinPremium here
        icon: images.logo,
        logoPath: "assets/icons/linkedin-premium.png",
        hasCustomLogo: false,
        color: "#b8d4e3",
    },
];

const PLATFORM_MAP = new Map<string, SubscriptionPlatform>(
    SUBSCRIPTION_CATALOG.map((platform) => [platform.id, platform])
);

export const findPlatformById = (platformId?: string): SubscriptionPlatform | undefined => {
    if (!platformId || platformId === OTHER_PLATFORM_ID) return undefined;
    return PLATFORM_MAP.get(platformId);
};

export const resolvePlatformIcon = (platformId?: string): ImageSourcePropType => {
    const platform = findPlatformById(platformId);
    return platform?.icon ?? images.logo;
};
