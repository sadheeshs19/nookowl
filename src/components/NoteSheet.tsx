import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from './icons';
import { Avatar, Button, Field, T } from './ui';
import { sendTopicNote } from '../lib/api';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme/ThemeProvider';

const MAX = 200;

export type NoteTarget = { id: string; body: string; username: string | null; avatar_path?: string | null };

/** Writes a short private note to a topic's author. It lands in their Inbox under Notes. */
export function NoteSheet({ topic, onClose }: { topic: NoteTarget | null; onClose: () => void }) {
  const { colors } = useTheme();
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const close = () => {
    setNote('');
    onClose();
  };

  const send = async () => {
    if (!topic || !note.trim()) return;
    setSending(true);
    try {
      await sendTopicNote(topic.id, note);
      haptic.success();
      setNote('');
      onClose();
      Alert.alert('Note sent', `${topic.username ?? 'They'} will see it in their Inbox.`);
    } catch (e) {
      Alert.alert('Could not send the note', e instanceof Error ? e.message : '');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={!!topic} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={close} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} />
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <View style={{ padding: 20, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={topic?.username} path={topic?.avatar_path} size={44} />
              <View style={{ flex: 1 }}>
                <T variant="title" style={{ fontSize: 20 }}>Note to {topic?.username ?? 'them'}</T>
                <T variant="small" muted numberOfLines={1}>On “{topic?.body}”</T>
              </View>
            </View>
            <Field
              label="Your note"
              placeholder="Say something kind about their topic"
              value={note}
              onChangeText={(t) => setNote(t.slice(0, MAX))}
              maxLength={MAX}
              multiline
              autoFocus
              style={{ minHeight: 88, paddingTop: 12, textAlignVertical: 'top' }}
              hint={`${note.length}/${MAX} · Only they can see it. They can reply in a chat.`}
            />
            <Button
              title="Send note"
              icon={<Icon name="send" size={18} color={colors.onAccent} />}
              onPress={send}
              loading={sending}
              disabled={!note.trim()}
            />
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
