import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { loadCallPrompts, ON_THIS_DAY, onThisDayList, WOULD_YOU_RATHER } from '../lib/callPrompts';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { fonts } from '../theme/colors';
import { Icon } from './icons';
import { NIGHT } from './NightSky';

type Kind = 'wyr' | 'otd';

// Same start for both people in a call: a number from the call id.
function seedFrom(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Something to talk about during a call: "Would you rather" or "On this day".
 * Both people see the same card; switching or shuffling changes it for both (sent over a realtime channel).
 */
export function CallPrompt({ callId }: { callId: string }) {
  // Built-in prompts at first, then the ones from Supabase as soon as they load.
  const [lists, setLists] = useState({ wyr: WOULD_YOU_RATHER, otd: ON_THIS_DAY });
  useEffect(() => {
    let alive = true;
    loadCallPrompts().then((l) => alive && setLists(l));
    return () => {
      alive = false;
    };
  }, []);
  const otd = useMemo(() => onThisDayList(lists.otd), [lists.otd]);
  const seed = useMemo(() => seedFrom(callId), [callId]);
  const [kind, setKind] = useState<Kind>('wyr');
  const [n, setN] = useState(0); // how many times it's been shuffled
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    const ch = supabase.channel(`call-prompt-${callId}`, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'prompt' }, ({ payload }) => {
      if (payload?.kind === 'wyr' || payload?.kind === 'otd') setKind(payload.kind);
      if (typeof payload?.n === 'number') setN(payload.n);
    }).subscribe();
    channel.current = ch;
    return () => {
      supabase.removeChannel(ch);
      channel.current = null;
    };
  }, [callId]);

  const share = (k: Kind, i: number) => {
    setKind(k);
    setN(i);
    channel.current?.send({ type: 'broadcast', event: 'prompt', payload: { kind: k, n: i } }).catch(() => {});
  };

  const wyr = lists.wyr[(seed + n) % lists.wyr.length];
  // "On this day" starts with today (or the closest date) and moves outwards.
  const moment = otd[n % otd.length];

  const tab = (k: Kind, label: string) => {
    const on = kind === k;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        onPress={() => {
          if (on) return;
          haptic.select();
          share(k, 0);
        }}
        style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? NIGHT.glassOn : 'transparent' }}
      >
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: on ? '#1C1917' : NIGHT.muted }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ alignSelf: 'stretch', padding: 14, paddingTop: 10, borderRadius: 22, backgroundColor: NIGHT.glass, gap: 10, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {tab('wyr', 'Would you rather')}
        {tab('otd', 'On this day')}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show another one"
          onPress={() => {
            haptic.tap();
            share(kind, n + 1);
          }}
          hitSlop={8}
          style={{ marginLeft: 'auto', width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: NIGHT.glass }}
        >
          <Icon name="play" size={14} color={NIGHT.text} />
        </Pressable>
      </View>
      {kind === 'otd' ? (
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: '#FDE68A' }}>{moment.label}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: NIGHT.text }}>{moment.text}</Text>
        </View>
      ) : (
        <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: NIGHT.text }}>{wyr}</Text>
      )}
      <Text style={{ fontFamily: fonts.body, fontSize: 11, color: NIGHT.muted }}>You both see this card.</Text>
    </View>
  );
}
