# Moodverse — Expo Go 58 Mobile App

This directory contains the native **Expo SDK 58 (React Native 0.88)** mobile wrapper for **Moodverse**, ready to run in **Expo Go 58** on Android and iOS or compile into a Google Play `.aab` via EAS Build.

## Run on Expo Go 58

1. Open a terminal inside `expo-app`:
   ```bash
   cd expo-app
   npm install
   npx expo install --fix
   npx expo start
   ```
2. Open **Expo Go (SDK 58)** on your iPhone or Android device and scan the QR code.

## Optional: Point to a Custom Server URL

By default, the app connects to your hosted Moodverse URL configured in `app.json`. To test against a local or custom domain, create `.env` inside `expo-app`:

```env
EXPO_PUBLIC_MOODVERSE_URL="https://your-deployed-moodverse-url"
```

## Notes for Expo Go 58

- **Sign-In:** Use **Email & Password** sign-in or **Create Account** inside Expo Go (Google OAuth popups are restricted by Google inside embedded mobile WebViews).
- **Live Voice Microphone:** Microphone permissions are configured via `expo-audio` and WebView permission handlers. On Android, if Expo Go's sandbox restricts browser `getUserMedia`, create an Expo Development Build (`npx expo run:android` or `eas build --profile preview --platform android`) for full native microphone access.
- **Google Play Production Build:** Run `eas build --platform android --profile production` to generate a Play Store `.aab`.
