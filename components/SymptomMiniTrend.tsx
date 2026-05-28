import { View } from 'react-native';
import type { Symptom } from '@/lib/types';
import { colors } from '@/constants/colors';

// Ein Punkt im Mini-Trend: numerischer Wert (skala) ODER bool (yes_no).
export interface TrendPoint {
  value_numeric?: number | null;
  value_bool?: boolean | null;
}

interface Props {
  symptom: Pick<Symptom, 'input_type' | 'scale_min' | 'scale_max'>;
  // Älteste zuerst, jüngste zuletzt (links → rechts)
  points: TrendPoint[];
  // Max-Höhe des Bars in px (Default 24)
  maxHeight?: number;
  color?: string;
}

// Einfache Bar-Sparkline. Die "richtigen" Liniencharts kommen mit Phase 4
// + react-native-gifted-charts. Bis dahin reichen Bars für den Trend-Eindruck.
export function SymptomMiniTrend({ symptom, points, maxHeight = 24, color }: Props) {
  const accent = color ?? colors.warning;
  const max = Math.max(1, symptom.scale_max ?? 10);

  return (
    <View style={{ height: maxHeight }} className="flex-row items-end gap-[2px]">
      {points.map((p, idx) => {
        let h = 2;
        let hasValue = false;
        if (symptom.input_type === 'scale_0_10') {
          if (p.value_numeric != null) {
            hasValue = true;
            h = Math.max(2, (p.value_numeric / max) * maxHeight);
          }
        } else {
          if (p.value_bool != null) {
            hasValue = true;
            h = p.value_bool ? maxHeight : 4;
          }
        }
        return (
          <View
            key={idx}
            style={{
              height: h,
              flex: 1,
              backgroundColor: hasValue ? accent : colors.border,
              borderRadius: 1.5,
            }}
          />
        );
      })}
    </View>
  );
}
