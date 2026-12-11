import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Constants from "expo-constants";
import { AudioModule } from "expo-audio";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

const DEFAULT_MOODVERSE_URL =
  process.env.EXPO_PUBLIC_MOODVERSE_URL ||
  (Constants.expoConfig?.extra?.moodverseUrl as string | undefined) ||
  "https://ais-pre-vpq2cynd7guyiye56vmp7n-448701391322.asia-southeast1.run.app";

const INJECTED_EXPO_BRIDGE = `
  (function () {
    window.__MOODVERSE_EXPO_GO__ = true;
    try {
      var isDark = document.documentElement.classList.contains('dark');
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(
        JSON.stringify({ type: 'MOODVERSE_THEME', isDark: isDark })
      );
    } catch (e) {}
  })();
  true;
`;

function isSafeInAppUrl(url: string, appHost: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "about:" || parsed.protocol === "blob:" || parsed.protocol === "data:") {
      return true;
    }
    if (parsed.host === appHost) return true;
    if (
      parsed.host.endsWith(".firebaseapp.com") ||
      parsed.host.endsWith(".web.app") ||
      parsed.host.endsWith(".googleapis.com") ||
      parsed.host === "accounts.google.com"
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function MoodverseShell() {
  const webViewRef = useRef<WebView<{}> | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const appHost = React.useMemo(() => {
    try {
      return new URL(DEFAULT_MOODVERSE_URL).host;
    } catch {
      return "";
    }
  }, []);

  // Request microphone permission up front so Aura Live Voice is ready
  useEffect(() => {
    void AudioModule.requestRecordingPermissionsAsync().catch(() => {
      // User may grant later when opening Voice Companion
    });
  }, []);

  // Wire Android hardware back button to WebView history
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        isDark?: boolean;
        style?: "light" | "medium" | "success";
      };
      if (data.type === "MOODVERSE_THEME" && typeof data.isDark === "boolean") {
        setIsDark(data.isDark);
      } else if (data.type === "MOODVERSE_HAPTIC") {
        if (data.style === "success") {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (data.style === "medium") {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        } else {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      }
    } catch {
      // Ignore non-JSON messages
    }
  }, []);

  const handleRetry = useCallback(() => {
    setLoadError(null);
    setIsLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  const bgColor = isDark ? "#0b1120" : "#f3f6fc";

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: bgColor }]}
      edges={["top", "left", "right", "bottom"]}
    >
      <StatusBar style={isDark ? "light" : "dark"} />

      {loadError ? (
        <View style={[styles.centerState, { backgroundColor: bgColor }]}>
          <Text style={[styles.title, isDark && styles.textLight]}>
            Unable to connect to Moodverse
          </Text>
          <Text style={[styles.subtitle, isDark && styles.textMutedDark]}>
            {loadError}
          </Text>
          <Pressable
            onPress={handleRetry}
            style={({ pressed }) => [
              styles.retryButton,
              pressed && styles.retryButtonPressed,
            ]}
          >
            <Text style={styles.retryButtonText}>Retry Connection</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.webviewWrap}>
          <WebView<{}>
            key={reloadNonce}
            ref={webViewRef}
            source={{ uri: DEFAULT_MOODVERSE_URL }}
            style={[styles.webview, { backgroundColor: bgColor }]}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grant"
            allowsBackForwardNavigationGestures
            allowsFullscreenVideo
            setSupportMultipleWindows={false}
            pullToRefreshEnabled
            injectedJavaScriptBeforeContentLoaded={INJECTED_EXPO_BRIDGE}
            onMessage={handleMessage}
            onNavigationStateChange={(navState) => setCanGoBack(navState.canGoBack)}
            onLoadStart={() => setIsLoading(true)}
            onLoadEnd={() => setIsLoading(false)}
            onError={(syntheticEvent) => {
              const desc =
                syntheticEvent.nativeEvent?.description ||
                "Please check your internet connection and try again.";
              setIsLoading(false);
              setLoadError(desc);
            }}
            onShouldStartLoadWithRequest={(req) => {
              const { url } = req;
              if (url.startsWith("tel:") || url.startsWith("sms:") || url.startsWith("mailto:")) {
                void Linking.openURL(url).catch(() => {});
                return false;
              }
              if (isSafeInAppUrl(url, appHost)) {
                return true;
              }
              void Linking.openURL(url).catch(() => {});
              return false;
            }}
          />

          {isLoading && (
            <View
              pointerEvents="none"
              style={[styles.loadingOverlay, { backgroundColor: bgColor }]}
            >
              <ActivityIndicator size="large" color="#4f46e5" />
              <Text style={[styles.loadingLabel, isDark && styles.textLight]}>
                Opening Moodverse...
              </Text>
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MoodverseShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webviewWrap: {
    flex: 1,
    position: "relative",
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e1b4b",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0f172a",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 20,
    color: "#475569",
    textAlign: "center",
  },
  textLight: {
    color: "#f8fafc",
  },
  textMutedDark: {
    color: "#94a3b8",
  },
  retryButton: {
    marginTop: 8,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryButtonPressed: {
    opacity: 0.85,
  },
  retryButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
});
