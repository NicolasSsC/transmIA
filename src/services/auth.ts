import 'react-native-url-polyfill/auto';
import { AuthClient, createClient, processLock } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const options = {
  persistSession: true,
  storage: {
    getItem: (name: string) => SecureStore.getItemAsync(name),
    setItem: (name: string, value: string) => SecureStore.setItemAsync(name, value),
    removeItem: (name: string) => SecureStore.deleteItemAsync(name),
  },
  autoRefreshToken: true,
  detectSessionInUrl: false,
  lock: processLock,
};

// Railway serves GoTrue directly. Hosted Supabase uses the gateway at /auth/v1.
const railwayUrl = process.env.EXPO_PUBLIC_RAILWAY_AUTH_URL
  || 'https://supabase-auth-production-da485e1d.up.railway.app';
export const auth = url && key
  ? createClient(url, key, { auth: options }).auth
  : new AuthClient({ ...options, url: railwayUrl, storageKey: 'taller.railway.session' });

export const lastEmailKey = 'taller.last-email';
