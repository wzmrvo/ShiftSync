import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatDateShort, formatTime, formatTime12, isValidDate, parseTime } from '@/core/time';
import { useAppTheme } from './theme';

export function Screen({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  loading = false,
  error = null,
  onRetry,
  edges = ['bottom'],
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();

  if (loading) {
    return (
      <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.bg }]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.bg }]}>
        <View style={[styles.center, { padding: 24 }]}>
          <Ionicons name="alert-circle-outline" size={36} color={colors.danger} />
          <Text style={[styles.errorText, { color: colors.text }]}>{error}</Text>
          {onRetry ? <Button title="Retry" onPress={onRetry} style={{ marginTop: 12 }} /> : null}
        </View>
      </SafeAreaView>
    );
  }

  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, style]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        ) : undefined
      }>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.scrollContent, style]}>{children}</View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  const baseStyle: StyleProp<ViewStyle> = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.border },
    style,
  ];
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [baseStyle, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={baseStyle}>{children}</View>;
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[styles.sectionAction, { color: colors.text }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.segWrap,
        { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
      ]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[
              styles.segItem,
              active && { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text
              style={[
                styles.segText,
                { color: active ? colors.text : colors.textMuted },
              ]}
              numberOfLines={1}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled = false,
  loading = false,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'md' | 'sm';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.danger
        : variant === 'secondary'
          ? colors.surface
          : 'transparent';
  const fg =
    variant === 'primary'
      ? colors.primaryText
      : variant === 'danger'
        ? '#FFFFFF'
        : colors.text;
  const border = variant === 'secondary' ? colors.border : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' && styles.buttonSm,
        { backgroundColor: bg, borderColor: border },
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 15 : 17} color={fg} /> : null}
          <Text style={[styles.buttonText, size === 'sm' && { fontSize: 13 }, { color: fg }]}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  const { colors } = useAppTheme();
  const map = {
    neutral: { bg: colors.surfaceAlt, fg: colors.textMuted },
    primary: { bg: colors.primarySoft, fg: colors.text },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    accent: { bg: colors.accentSoft, fg: colors.accent },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: map.bg }]}>
      <Text style={[styles.badgeText, { color: map.fg }]}>{label}</Text>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  color?: string;
}) {
  const { colors } = useAppTheme();
  const activeBg = color ?? colors.primary;
  const activeFg = color ? '#FFFFFF' : colors.primaryText;
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? activeBg : colors.surface,
          borderColor: selected ? activeBg : colors.border,
        },
      ]}>
      <Text
        style={[
          styles.chipText,
          { color: selected ? activeFg : colors.text },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Input({
  label,
  error,
  style,
  ...rest
}: TextInputProps & {
  label?: string;
  error?: string | null;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.inputGroup}>
      {label ? <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        {...rest}
        style={[
          styles.input,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: error ? colors.danger : colors.border,
            color: colors.text,
          },
          rest.multiline && { minHeight: 68, textAlignVertical: 'top' },
          style,
        ]}
      />
      {error ? <Text style={[styles.inputError, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

export function Divider() {
  const { colors } = useAppTheme();
  return <View style={[styles.divider, { backgroundColor: colors.border }]} />;
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.empty, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Ionicons name={icon} size={28} color={colors.textMuted} />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.emptyMsg, { color: colors.textMuted }]}>{message}</Text>
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} size="sm" style={{ marginTop: 8 }} />
      ) : null}
    </View>
  );
}

export function MetricTile({
  label,
  value,
  sub,
  toneColor,
}: {
  label: string;
  value: string;
  sub?: string;
  toneColor?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.metricTile, { backgroundColor: colors.surfaceAlt }]}>
      <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[styles.metricValue, { color: toneColor ?? colors.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}>
        {value}
      </Text>
      {sub ? (
        <Text style={[styles.metricSub, { color: colors.textMuted }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

export function TimeField({
  label,
  minutes,
  onChange,
}: {
  label: string;
  minutes: number;
  onChange: (minutes: number) => void;
}) {
  const { mode, colors } = useAppTheme();
  const [open, setOpen] = useState(false);

  const pickerDate = new Date(2026, 0, 1, Math.floor(minutes / 60), minutes % 60, 0, 0);

  const handleNativeChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (selected) {
      onChange(selected.getHours() * 60 + selected.getMinutes());
    }
  };

  if (Platform.OS === 'web') {
    return (
      <View style={styles.inputGroup}>
        <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{label}</Text>
        {React.createElement('input', {
          type: 'time',
          value: formatTime(minutes),
          onChange: (e: { target?: { value?: string } }) => {
            const val = e?.target?.value;
            if (!val) return;
            try {
              onChange(parseTime(val));
            } catch {
              // ignore incomplete value
            }
          },
          style: {
            backgroundColor: colors.surfaceAlt,
            border: `1px solid ${colors.border}`,
            borderRadius: 10,
            color: colors.text,
            colorScheme: mode,
            fontSize: 15,
            padding: '10px 12px',
            width: '100%',
            boxSizing: 'border-box',
            minHeight: 44,
            fontFamily: 'inherit',
            outline: 'none',
          },
        })}
      </View>
    );
  }

  return (
    <View style={styles.inputGroup}>
      <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.pickerBtn,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}>
        <Ionicons name="time-outline" size={16} color={colors.textMuted} />
        <Text style={[styles.pickerText, { color: colors.text }]}>{formatTime12(minutes)}</Text>
      </Pressable>
      {open && Platform.OS === 'android' ? (
        <DateTimePicker
          value={pickerDate}
          mode="time"
          is24Hour={false}
          onChange={handleNativeChange}
        />
      ) : null}
      {Platform.OS === 'ios' ? (
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <Pressable style={styles.iosBackdrop} onPress={() => setOpen(false)}>
            <Pressable
              onPress={() => {}}
              style={[
                styles.iosSheet,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.iosHeader}>
                <Text style={[styles.iosTitle, { color: colors.text }]}>{label}</Text>
                <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                  <Text style={[styles.iosDone, { color: colors.text }]}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={pickerDate}
                mode="time"
                display="spinner"
                themeVariant={mode}
                onChange={handleNativeChange}
              />
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

export function DateField({
  label,
  date,
  onChange,
}: {
  label: string;
  date: string;
  onChange: (date: string) => void;
}) {
  const { mode, colors } = useAppTheme();
  const [open, setOpen] = useState(false);

  const [y, m, d] = isValidDate(date) ? date.split('-').map(Number) : [2026, 12, 18];
  const pickerDate = new Date(y, m - 1, d, 12, 0, 0, 0);

  const handleNativeChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (selected) {
      const yy = selected.getFullYear();
      const mm = String(selected.getMonth() + 1).padStart(2, '0');
      const dd = String(selected.getDate()).padStart(2, '0');
      onChange(`${yy}-${mm}-${dd}`);
    }
  };

  if (Platform.OS === 'web') {
    return (
      <View style={styles.inputGroup}>
        <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{label}</Text>
        {React.createElement('input', {
          type: 'date',
          value: isValidDate(date) ? date : '',
          onChange: (e: { target?: { value?: string } }) => {
            const val = e?.target?.value;
            if (val && isValidDate(val)) onChange(val);
          },
          style: {
            backgroundColor: colors.surfaceAlt,
            border: `1px solid ${colors.border}`,
            borderRadius: 10,
            color: colors.text,
            colorScheme: mode,
            fontSize: 15,
            padding: '10px 12px',
            width: '100%',
            boxSizing: 'border-box',
            minHeight: 44,
            fontFamily: 'inherit',
            outline: 'none',
          },
        })}
      </View>
    );
  }

  return (
    <View style={styles.inputGroup}>
      <Text style={[styles.inputLabel, { color: colors.textMuted }]}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.pickerBtn,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}>
        <Ionicons name="calendar-outline" size={16} color={colors.textMuted} />
        <Text style={[styles.pickerText, { color: colors.text }]}>
          {isValidDate(date) ? `${formatDateShort(date)}, ${y}` : date}
        </Text>
      </Pressable>
      {open && Platform.OS === 'android' ? (
        <DateTimePicker value={pickerDate} mode="date" onChange={handleNativeChange} />
      ) : null}
      {Platform.OS === 'ios' ? (
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <Pressable style={styles.iosBackdrop} onPress={() => setOpen(false)}>
            <Pressable
              onPress={() => {}}
              style={[
                styles.iosSheet,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.iosHeader}>
                <Text style={[styles.iosTitle, { color: colors.text }]}>{label}</Text>
                <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                  <Text style={[styles.iosDone, { color: colors.text }]}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={pickerDate}
                mode="date"
                display="spinner"
                themeVariant={mode}
                onChange={handleNativeChange}
              />
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

export function ColorPicker({
  colorsList,
  selected,
  onSelect,
}: {
  colorsList: string[];
  selected: string;
  onSelect: (color: string) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.colorRow}>
      {colorsList.map((c) => {
        const active = c.toLowerCase() === selected.toLowerCase();
        return (
          <Pressable
            key={c}
            onPress={() => onSelect(c)}
            style={[
              styles.colorSwatch,
              { backgroundColor: c },
              active && { borderWidth: 2.5, borderColor: colors.text },
            ]}>
            {active ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function showAlert(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}

export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void,
  confirmLabel = 'Confirm',
  destructive = true,
) {
  if (Platform.OS === 'web') {
    const ok = typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`);
    if (ok) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: confirmLabel,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
}

export function PinPadModal({
  visible,
  title,
  subtitle,
  onSubmit,
  onCancel,
  error,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onSubmit: (pin: string) => void;
  onCancel?: () => void;
  error?: string | null;
}) {
  const { colors } = useAppTheme();
  const [pin, setPin] = useState('');

  const append = (d: string) => {
    if (pin.length < 6) setPin((p) => p + d);
  };
  const back = () => setPin((p) => p.slice(0, -1));
  const submit = () => {
    if (pin.length >= 4) {
      const current = pin;
      setPin('');
      onSubmit(current);
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.pinCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="lock-closed" size={26} color={colors.text} />
          <Text style={[styles.pinTitle, { color: colors.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.pinSub, { color: colors.textMuted }]}>{subtitle}</Text> : null}

          <View style={styles.dotsRow}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    backgroundColor: i < pin.length ? colors.text : colors.surfaceAlt,
                    borderColor: colors.border,
                  },
                ]}
              />
            ))}
          </View>

          {error ? <Text style={[styles.inputError, { color: colors.danger, marginBottom: 8 }]}>{error}</Text> : null}

          <View style={styles.padGrid}>
            {keys.map((k) => {
              if (k === 'back') {
                return (
                  <Pressable key={k} onPress={back} style={[styles.padKey, { backgroundColor: colors.surfaceAlt }]}>
                    <Ionicons name="backspace-outline" size={22} color={colors.text} />
                  </Pressable>
                );
              }
              if (k === 'ok') {
                return (
                  <Pressable
                    key={k}
                    onPress={submit}
                    disabled={pin.length < 4}
                    style={[
                      styles.padKey,
                      { backgroundColor: pin.length >= 4 ? colors.primary : colors.surfaceAlt },
                    ]}>
                    <Ionicons
                      name="checkmark"
                      size={22}
                      color={pin.length >= 4 ? colors.primaryText : colors.textMuted}
                    />
                  </Pressable>
                );
              }
              return (
                <Pressable
                  key={k}
                  onPress={() => append(k)}
                  style={({ pressed }) => [
                    styles.padKey,
                    { backgroundColor: colors.surfaceAlt },
                    pressed && { opacity: 0.7 },
                  ]}>
                  <Text style={[styles.padKeyText, { color: colors.text }]}>{k}</Text>
                </Pressable>
              );
            })}
          </View>

          {onCancel ? (
            <Button title="Cancel" variant="ghost" onPress={() => { setPin(''); onCancel(); }} style={{ marginTop: 8 }} />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 36,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: 15, textAlign: 'center', marginTop: 12 },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  sectionTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  sectionAction: { fontSize: 13, fontWeight: '700' },
  segWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
  },
  segItem: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segText: { fontSize: 13, fontWeight: '700' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  buttonSm: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8 },
  buttonText: { fontSize: 14, fontWeight: '600' },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  inputGroup: { gap: 5 },
  inputLabel: { fontSize: 12, fontWeight: '600' },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  inputError: { fontSize: 12, fontWeight: '500' },
  divider: { height: StyleSheet.hairlineWidth, width: '100%' },
  empty: {
    alignItems: 'center',
    padding: 22,
    borderRadius: 12,
    borderWidth: 1,
    gap: 5,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  emptyMsg: { fontSize: 13, textAlign: 'center' },
  metricTile: {
    flex: 1,
    minWidth: 0,
    padding: 10,
    borderRadius: 10,
    gap: 2,
  },
  metricLabel: { fontSize: 11, fontWeight: '600' },
  metricValue: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  metricSub: { fontSize: 11 },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  pickerText: { fontSize: 15, fontWeight: '500' },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  colorSwatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  pinCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  pinTitle: { fontSize: 18, fontWeight: '700' },
  pinSub: { fontSize: 13, textAlign: 'center' },
  dotsRow: { flexDirection: 'row', gap: 10, marginVertical: 12 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  padGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 240,
    gap: 12,
    justifyContent: 'center',
  },
  padKey: {
    width: 68,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  padKeyText: { fontSize: 20, fontWeight: '600' },
  iosBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  iosSheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    paddingBottom: 24,
  },
  iosHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  iosTitle: { fontSize: 15, fontWeight: '700' },
  iosDone: { fontSize: 15, fontWeight: '700' },
});
