import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from './theme';

export function BrandMark({
  size = 38,
  showTitle = true,
  subtitle,
}: {
  size?: number;
  showTitle?: boolean;
  subtitle?: string;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.row}>
      <Image
        source={require('@/assets/images/icon.png')}
        style={[
          styles.logo,
          {
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.26),
            borderColor: colors.border,
          },
        ]}
        resizeMode="cover"
      />
      {showTitle ? (
        <View style={{ flexShrink: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>ShiftSync</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  logo: { borderWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 12, marginTop: 1 },
});
