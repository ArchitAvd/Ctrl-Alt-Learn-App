import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode, type RefObject } from 'react';
import { Keyboard, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type HostInstance, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Link } from '../schema';
import { useCoach } from '../state';

// The app is always dark.
const theme = {
  bg: '#0f1012', surface: '#191919', text: '#efefef', muted: '#a6a6a6', line: '#333538',
  accent: '#84b9f3', onAccent: '#0d1b2c', soft: '#1c2b3d', good: '#6fce82', bad: '#ff9b93',
  bar: '#338ced',
  /** Given to the plan's tracks in order. */
  tracks: ['#338ced', '#e76624', '#00a888', '#b57bee', '#d9a520', '#e0608f'],
};
export const useTheme = () => theme;
export const useTrackName = () => {
  const { tracks } = useCoach().content.plan;
  return (id: string) => tracks.find((t) => t.id === id)?.name ?? id;
};

type TProps = PropsWithChildren<{ kind?: 'title' | 'heading' | 'body' | 'small'; muted?: boolean; bold?: boolean; color?: string; style?: TextStyle; lines?: number }>;
export function T({ kind = 'body', muted, bold, color, style, lines, children }: TProps) {
  const c = useTheme();
  return (
    <Text numberOfLines={lines} accessibilityRole={kind === 'title' || kind === 'heading' ? 'header' : undefined}
      style={[s[kind], { color: color ?? (muted ? c.muted : c.text) }, bold && { fontWeight: '600' }, style]}>
      {children}
    </Text>
  );
}
/** How much of a view the keyboard covers. Edge-to-edge Android does not shrink the window for it. */
function useKeyboardOverlap(ref: RefObject<HostInstance | null>) {
  const [overlap, setOverlap] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) =>
      ref.current?.measureInWindow((_x, y, _w, h) => setOverlap(Math.max(0, y + h - e.endCoordinates.screenY))),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setOverlap(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ref]);
  return overlap;
}
export function Screen({ children }: PropsWithChildren) {
  const c = useTheme();
  const ref = useRef<HostInstance>(null);
  const overlap = useKeyboardOverlap(ref);
  const { bottom } = useSafeAreaInsets();
  return (
    <View ref={ref} collapsable={false} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, marginBottom: overlap }}>
        <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 24 + bottom }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </View>
  );
}
export function Panel({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const c = useTheme();
  return <View style={[s.panel, { backgroundColor: c.surface, borderColor: c.line }, style]}>{children}</View>;
}
export const Row = ({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) => <View style={[s.row, style]}>{children}</View>;

type BtnProps = { title: string; onPress(): void; kind?: 'primary' | 'plain'; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap; style?: ViewStyle };
export function Button({ title, onPress, kind = 'primary', disabled, icon, style }: BtnProps) {
  const c = useTheme();
  const primary = kind === 'primary';
  const ink = primary ? c.onAccent : c.accent;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, { backgroundColor: primary ? c.accent : 'transparent', borderColor: primary ? c.accent : c.line, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style]}>
      {icon && <Ionicons name={icon} size={18} color={ink} />}
      <Text style={[s.body, { color: ink, fontWeight: '600' }]}>{title}</Text>
    </Pressable>
  );
}
export function Choices<V extends string | number>({ label, options, value, onChange }: { label: string; options: { value: V; label: string }[]; value?: V; onChange(v: V): void }) {
  const c = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.choices}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${label}: ${o.label}`} onPress={() => onChange(o.value)}
            style={[s.choice, { borderColor: on ? c.accent : c.line, backgroundColor: on ? c.soft : c.surface }]}>
            <Text style={[s.body, { color: on ? c.accent : c.text, fontWeight: on ? '600' : '400' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Check({ label, done, onPress }: { label: string; done: boolean; onPress(): void }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={label} onPress={onPress} style={s.check}>
      <Ionicons name={done ? 'checkbox' : 'square-outline'} size={24} color={done ? c.good : c.muted} />
      <T style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
}
export function Input(props: TextInputProps & { label: string; hint?: string }) {
  const c = useTheme();
  const { label, hint, style, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      <T bold>{label}</T>
      {hint && <T kind="small" muted>{hint}</T>}
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} {...rest}
        style={[s.input, { color: c.text, borderColor: c.line, backgroundColor: c.bg }, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]} />
    </View>
  );
}
export function Dot({ track, size = 10 }: { track: string; size?: number }) {
  const c = useTheme();
  const index = useCoach().content.plan.tracks.findIndex((t) => t.id === track);
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.tracks[index] ?? c.muted }} />;
}
export function TrackLabel({ track, after }: { track: string; after?: string }) {
  const name = useTrackName();
  return <Row style={{ gap: 8 }}><Dot track={track} /><T kind="small" muted>{name(track)}{after ? ` · ${after}` : ''}</T></Row>;
}
export function OpenLink({ link }: { link: Link }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Open ${link.title}`} onPress={() => Linking.openURL(link.url).catch(() => undefined)} style={[s.check, { flexShrink: 1 }]}>
      <Text style={[s.body, { color: c.accent, flexShrink: 1 }]}>{link.title}</Text>
      <Ionicons name="open-outline" size={16} color={c.accent} />
    </Pressable>
  );
}
export const Bullets = ({ items }: { items: string[] }) => (
  <View style={{ gap: 6 }}>{items.map((i) => <Row key={i} style={{ alignItems: 'flex-start', gap: 8 }}><T muted>•</T><T style={{ flex: 1 }}>{i}</T></Row>)}</View>
);
export const Section = ({ title, children, right }: PropsWithChildren<{ title: string; right?: ReactNode }>) => (
  <View style={{ gap: 10 }}><Row style={{ justifyContent: 'space-between' }}><T kind="heading">{title}</T>{right}</Row>{children}</View>
);
export function Pager({ title, onPrev, onNext }: { title: string; onPrev(): void; onNext(): void }) {
  const c = useTheme();
  const arrow = (name: 'chevron-back' | 'chevron-forward', label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.arrow}><Ionicons name={name} size={24} color={c.accent} /></Pressable>
  );
  return <Row style={{ justifyContent: 'space-between' }}>{arrow('chevron-back', 'Previous', onPrev)}<T kind="heading">{title}</T>{arrow('chevron-forward', 'Next', onNext)}</Row>;
}
const s = StyleSheet.create({
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
  screen: { padding: 16, gap: 20 },
  panel: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { minHeight: 48, borderRadius: 10, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, minWidth: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  check: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16 },
  arrow: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
});
