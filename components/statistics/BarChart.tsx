import { View, Text } from 'react-native';
import { colors } from '@/constants/colors';

export interface BarDatum {
  // Wird als X-Label genutzt (z.B. "Mo", "5.5.")
  label: string;
  // Optional, zeigt unter dem Bar einen kleineren Index
  subLabel?: string;
  value: number | null;
}

interface Props {
  data: BarDatum[];
  // Wenn nicht gesetzt: dynamisch aus Daten (mit 10% Headroom)
  yMax?: number;
  yMin?: number;
  // Optional: Y-Achsen-Linien (max 4 Werte)
  yTicks?: number[];
  height?: number;
  color?: string;
  // Wenn true: jeden Bar mit Wert beschriften (für kurze Reihen)
  showValueLabels?: boolean;
  unit?: string;
  emptyHint?: string;
}

// Vertikaler Bar-Chart ohne externe Deps. Y-Achse implizit; optional yTicks.
// Reicht für die Trend-Anzeigen in der Statistik-Sektion.
export function BarChart({
  data,
  yMax,
  yMin = 0,
  yTicks,
  height = 180,
  color = colors.warning,
  showValueLabels = false,
  unit = '',
  emptyHint = 'keine Daten',
}: Props) {
  if (data.length === 0) {
    return (
      <View
        style={{ height }}
        className="items-center justify-center rounded-xl border-[0.5px] border-border bg-surface-elevated"
      >
        <Text className="text-small text-text-tertiary">{emptyHint}</Text>
      </View>
    );
  }

  const numericValues = data
    .map((d) => d.value)
    .filter((v): v is number => v != null && Number.isFinite(v));
  const dynamicMax = numericValues.length > 0 ? Math.max(...numericValues) : 0;
  const effectiveMax = yMax ?? Math.max(1, dynamicMax * 1.1);
  const effectiveMin = yMin;
  const span = Math.max(0.0001, effectiveMax - effectiveMin);

  // Y-Tick-Linien
  const ticks = yTicks ?? defaultTicks(effectiveMin, effectiveMax);

  return (
    <View className="rounded-xl border-[0.5px] border-border bg-surface-elevated p-3">
      <View style={{ height, flexDirection: 'row' }}>
        {/* Y-Labels links */}
        <View style={{ width: 32, justifyContent: 'space-between' }}>
          {[...ticks].reverse().map((t) => (
            <Text
              key={t}
              numberOfLines={1}
              style={{ color: colors.textTertiary, fontSize: 10 }}
            >
              {formatTick(t)}
            </Text>
          ))}
        </View>

        {/* Plot-Area */}
        <View style={{ flex: 1, position: 'relative' }}>
          {/* Tick-Linien */}
          {ticks.map((t) => {
            const ratio = (t - effectiveMin) / span;
            const bottom = ratio * height;
            return (
              <View
                key={t}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom,
                  height: 1,
                  backgroundColor: colors.border,
                  opacity: 0.5,
                }}
              />
            );
          })}

          {/* Bars */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 2 }}>
            {data.map((d, i) => {
              const hasValue = d.value != null && Number.isFinite(d.value);
              const v = hasValue ? d.value! : effectiveMin;
              const ratio = Math.max(0, Math.min(1, (v - effectiveMin) / span));
              const h = hasValue ? Math.max(2, ratio * height) : 2;
              return (
                <View key={`${d.label}-${i}`} style={{ flex: 1, alignItems: 'center' }}>
                  {showValueLabels && hasValue ? (
                    <Text style={{ color: colors.textSecondary, fontSize: 9 }}>
                      {formatTick(d.value!)}
                      {unit}
                    </Text>
                  ) : null}
                  <View
                    style={{
                      width: '70%',
                      height: h,
                      backgroundColor: hasValue ? color : colors.border,
                      borderRadius: 2,
                    }}
                  />
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* X-Labels */}
      <View style={{ flexDirection: 'row', marginTop: 6, paddingLeft: 32, gap: 2 }}>
        {data.map((d, i) => {
          const show = shouldShowLabel(i, data.length);
          return (
            <View key={`${d.label}-${i}-x`} style={{ flex: 1, alignItems: 'center' }}>
              <Text
                numberOfLines={1}
                style={{
                  color: show ? colors.textTertiary : 'transparent',
                  fontSize: 9,
                }}
              >
                {d.label}
              </Text>
              {d.subLabel && show ? (
                <Text style={{ color: colors.textTertiary, fontSize: 9, opacity: 0.7 }}>
                  {d.subLabel}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function defaultTicks(min: number, max: number): number[] {
  // 4 Ticks: min, 1/3, 2/3, max
  const step = (max - min) / 3;
  return [min, min + step, min + 2 * step, max].map((t) => Math.round(t * 100) / 100);
}

function formatTick(n: number): string {
  if (!Number.isFinite(n)) return '–';
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`;
  if (Number.isInteger(n)) return n.toString();
  return n.toFixed(1);
}

function shouldShowLabel(i: number, n: number): boolean {
  // Bei wenigen Bars alle, sonst gleichmäßig verteilt 5–6 Labels.
  if (n <= 8) return true;
  const target = 6;
  const step = Math.ceil(n / target);
  return i % step === 0 || i === n - 1;
}
