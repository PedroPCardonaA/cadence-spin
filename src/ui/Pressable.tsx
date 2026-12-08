import * as Haptics from 'expo-haptics';
import { Pressable as RNPressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'medium' | 'select' | false;
};

/** Pressable with a subtle iOS-like dim + scale and a haptic tick. */
export function Tap({ style, haptic = 'light', onPress, ...rest }: Props) {
  return (
    <RNPressable
      {...rest}
      onPress={(e) => {
        if (haptic === 'select') void Haptics.selectionAsync();
        else if (haptic) void Haptics.impactAsync(haptic === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      style={({ pressed }) => [style, pressed && { opacity: 0.6, transform: [{ scale: 0.98 }] }]}
    />
  );
}
