/// <reference types="vite/client" />
interface Window {
  multiDesk: {
    listAccounts: () => Promise<Account[]>;
    addAccount: (name: string) => Promise<Account[]>;
    removeAccount: (id: string) => Promise<Account[]>;
    togglePin: (id: string) => Promise<Account[]>;
    setViewsVisible: (visible: boolean) => Promise<boolean>;
    openGithub: () => Promise<boolean>;
    getPrivacySettings: () => Promise<PrivacySettings>;
    setPrivacySettings: (settings: PrivacySettings) => Promise<PrivacySettings>;
    updateLayout: (layout: LayoutPayload) => Promise<boolean>;
    reloadAccount: (id: string) => Promise<boolean>;
    logoutAccount: (id: string) => Promise<boolean>;
    onWindowResized: (callback: () => void) => () => void;
  };
}
interface Account { id: string; name: string; createdAt: string; pinned: boolean; }
interface LayoutPayload {
  mode: "switch" | "grid";
  selectedId: string | null;
  panelIds: string[];
  rect: { x: number; y: number; width: number; height: number } | null;
}

interface PrivacySettings {
  enabled: boolean;
  blurNames: boolean;
  blurMessages: boolean;
  blurPreviews: boolean;
  blurAvatars: boolean;
  blurMedia: boolean;
  hoverReveal: boolean;
  intensity: number;
}
