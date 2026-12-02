import { Platform, StyleSheet } from 'react-native';

export const colors = {
  paper: '#FAF9F6',
  ink: '#252821',
  muted: '#616459',
  line: '#CBCDC3',
  accent: '#995C42',
  error: '#913C31',
};

export const typography = StyleSheet.create({
  title: {
    color: colors.ink,
    fontSize: 46,
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif' }),
    letterSpacing: -2,
  },
  body: { fontSize: 16, color: colors.muted, lineHeight: 24 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  error: { fontSize: 15, color: colors.error, lineHeight: 21 },
});
