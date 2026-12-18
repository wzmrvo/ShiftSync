import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { parsePeriodKey } from '@/core/cutoffs';
import { formatPeso } from '@/core/money';
import { getDb } from '@/db/client';
import { listPayslips, type PayslipRecord } from '@/db/repos/payroll';
import { useAppStore } from '@/store/useAppStore';
import { Badge, Card, EmptyState, Screen } from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

export default function PayslipsScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const dataVersion = useAppStore((s) => s.dataVersion);

  const [loading, setLoading] = useState(true);
  const [payslips, setPayslips] = useState<PayslipRecord[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!profile) return;
      try {
        const db = await getDb();
        const rows = await listPayslips(db, profile.id);
        if (active) setPayslips(rows);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile, dataVersion]);

  return (
    <Screen loading={loading}>
      {payslips.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title="No saved payslips yet"
          message="Open the Salary tab and tap Save Payslip to keep a copy you can export as PDF or print."
          actionLabel="Go to Salary"
          onAction={() => router.push('/(tabs)/salary')}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {payslips.map((p) => {
            const period = parsePeriodKey(p.periodKey);
            const variance =
              p.actualReceived !== null ? p.actualReceived - p.net : null;
            return (
              <Card
                key={p.id}
                onPress={() =>
                  router.push({ pathname: '/payslip/[id]', params: { id: p.id } })
                }>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.badges}>
                      <Text style={[styles.title, { color: colors.text }]}>{period.label}</Text>
                      <Badge label={`#${p.version}`} tone="primary" />
                      {p.status === 'SUPERSEDED' ? (
                        <Badge label="Older" tone="neutral" />
                      ) : null}
                    </View>
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      Saved {p.finalizedAt.slice(0, 10)} · Gross {formatPeso(p.gross)}
                    </Text>
                    {variance !== null ? (
                      <Text style={[styles.variance, { color: colors.text }]}>
                        Received: {formatPeso(p.actualReceived!)} ({variance >= 0 ? '+' : ''}
                        {formatPeso(variance)})
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={[styles.net, { color: colors.text }]}>{formatPeso(p.net)}</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  muted: { fontSize: 12 },
  variance: { fontSize: 12, fontWeight: '600' },
  net: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
