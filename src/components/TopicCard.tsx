import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { cardEdge, fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { cardStyle } from '../lib/cardStyles';
import type { FeedTopic } from '../lib/types';
import { timeAgo } from '../lib/format';
import { Icon } from './icons';
import { Avatar, T } from './ui';

const NIGHT_STARS = [
  [0.08, 0.14, 1.1], [0.22, 0.32, 0.8], [0.37, 0.1, 1.3], [0.55, 0.24, 0.9], [0.7, 0.08, 1.2],
  [0.86, 0.3, 0.9], [0.93, 0.12, 0.7], [0.15, 0.6, 0.8], [0.46, 0.5, 0.7], [0.78, 0.55, 1],
  [0.6, 0.78, 0.8], [0.3, 0.85, 1.1], [0.9, 0.82, 0.8],
];

/** The gradient behind a coloured topic card (and its little stars for Night sky). */
export function CardBackground({ styleKey }: { styleKey: string | null | undefined }) {
  const s = cardStyle(styleKey);
  const [size, setSize] = useState({ w: 0, h: 0 });
  if (!s) return null;
  const id = `card-${s.key}`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={s.from} />
              <Stop offset="1" stopColor={s.to} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={size.w} height={size.h} fill={`url(#${id})`} />
          {s.key === 'night'
            ? NIGHT_STARS.map(([x, y, r], i) => <Circle key={i} cx={x * size.w} cy={y * size.h} r={r} fill="#FFFFFF" opacity={0.75} />)
            : null}
        </Svg>
      ) : null}
    </View>
  );
}

export function TopicCard({
  topic,
  isMine,
  onLike,
  onComments,
  onNote,
  onOpenAuthor,
}: {
  topic: FeedTopic;
  isMine: boolean;
  onLike: () => void;
  onComments: () => void;
  /** Opens the sheet for a private note to the author. */
  onNote: () => void;
  onOpenAuthor?: () => void;
}) {
  const { colors } = useTheme();
  const styled = !!cardStyle(topic.style);
  const meta = [topic.city, topic.languages.slice(0, 2).join(', ')].filter(Boolean).join(' · ');

  return (
    <View style={{ borderRadius: 22, padding: 16, gap: 12, backgroundColor: colors.card, ...cardEdge(colors) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${topic.username}’s profile${topic.open_to_calls ? ', open to calls' : ''}`}
          disabled={!onOpenAuthor}
          onPress={onOpenAuthor}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          <View>
            <Avatar name={topic.username} path={topic.avatar_path} />
            {topic.open_to_calls ? (
              <View
                style={{
                  position: 'absolute', right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7,
                  backgroundColor: colors.online, borderWidth: 2, borderColor: colors.card,
                }}
              />
            ) : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="label">{topic.username}</T>
            {meta ? <T variant="small" muted numberOfLines={1}>{meta}</T> : null}
          </View>
        </Pressable>
        <T variant="small" muted>{timeAgo(topic.created_at)}</T>
      </View>

      {/* The topic itself; a coloured style fills just this panel. */}
      <View
        style={
          styled
            ? { borderRadius: 18, padding: 18, minHeight: 130, overflow: 'hidden', flexDirection: 'row', alignItems: 'flex-start', gap: 10 }
            : { flexDirection: 'row', alignItems: 'flex-start', gap: 10 }
        }
      >
        <CardBackground styleKey={topic.style} />
        <Text
          style={{
            flex: 1,
            fontFamily: fonts.displaySemi,
            fontSize: styled ? 23 : 20,
            lineHeight: styled ? 30 : 26,
            letterSpacing: -0.1,
            color: styled ? '#FFFFFF' : colors.text,
          }}
        >
          {topic.body}
        </Text>
        {topic.mood ? <Text accessibilityLabel={`Mood ${topic.mood}`} style={{ fontSize: styled ? 34 : 28 }}>{topic.mood}</Text> : null}
      </View>

      {topic.tags.length ? (
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted, marginTop: -2 }}>
          {topic.tags.map((t) => `#${t}`).join('  ')}
        </Text>
      ) : null}

      {topic.last_comment_body ? (
        <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.muted }} numberOfLines={1}>
          <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>{topic.last_comment_username} </Text>
          {topic.last_comment_body}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginHorizontal: -8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Like, ${topic.like_count} likes`}
          accessibilityState={{ selected: topic.liked_by_me }}
          onPress={onLike}
          style={pill}
        >
          <Icon name="heart" filled={topic.liked_by_me} color={topic.liked_by_me ? colors.like : colors.muted} size={20} />
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: topic.liked_by_me ? colors.like : colors.muted }}>{topic.like_count}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Comments, ${topic.comment_count}`} onPress={onComments} style={pill}>
          <Icon name="comment" color={colors.muted} size={20} />
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.muted }}>{topic.comment_count}</Text>
        </Pressable>
        {/* A private note to the author: a small action here, not a big button, so the topic stays the focus. */}
        {!isMine && topic.allow_notes !== false ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Send a note to the author" onPress={onNote} style={[pill, { marginLeft: 'auto' }]}>
            <Icon name="message" color={colors.muted} size={19} />
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.muted }}>Note</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const pill = { minHeight: 40, paddingHorizontal: 8, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 };
