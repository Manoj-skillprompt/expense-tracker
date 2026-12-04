import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json. Google Sign-In (for the optional Google Drive backup) is only
 * wired in when its OAuth client ID is provided, so builds without Google Cloud
 * setup still succeed (the Drive section then says it isn't configured).
 *
 *   EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=1234-abcd.apps.googleusercontent.com
 *
 * Client IDs of installed apps are public identifiers, not secrets.
 */
const GOOGLE_SIGNIN = '@react-native-google-signin/google-signin';

/** "1234-abcd.apps.googleusercontent.com" → "com.googleusercontent.apps.1234-abcd" */
function reversedClientId(clientId: string): string {
  return clientId.split('.').reverse().join('.');
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins = (config.plugins ?? []).filter((p) => (Array.isArray(p) ? p[0] : p) !== GOOGLE_SIGNIN);
  // iOS needs the reversed client ID as a URL scheme. Android needs no plugin at all
  // (it matches the app's SHA-1 registered in Google Cloud), and a bare plugin entry
  // would switch the plugin into Firebase mode, so we add it only when configured.
  if (iosClientId) plugins.push([GOOGLE_SIGNIN, { iosUrlScheme: reversedClientId(iosClientId) }]);
  return { ...config, plugins } as ExpoConfig;
};
