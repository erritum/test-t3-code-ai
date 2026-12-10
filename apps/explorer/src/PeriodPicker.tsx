import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { periodChoices, periodIndex, type Frequency } from '../../../packages/core/src/domain';
import { colours as c } from './tokens';

type Option = { value: string; label: string };

function Choice({ label, value, options, onChange }: { label: string; value: string; options: Option[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const picker = <Picker accessibilityLabel={label} selectedValue={value} onValueChange={(selected: string | number) => onChange(String(selected))} style={styles.picker}>
    {options.map((option) => <Picker.Item key={option.value} label={option.label} value={option.value} />)}
  </Picker>;
  return <View style={styles.choice}>
    <Text style={styles.label}>{label}</Text>
    {Platform.OS === 'ios' ? <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${options.find((option) => option.value === value)?.label ?? value}`} onPress={() => setOpen(true)} style={styles.iosButton}><Text style={styles.iosButtonText}>{options.find((option) => option.value === value)?.label} ▾</Text></Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.modalBackdrop}><View style={styles.modalContent}><Text style={styles.modalTitle}>{label}</Text>{picker}<Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.done}><Text style={styles.doneText}>Done</Text></Pressable></View></View>
      </Modal>
    </> : <View style={styles.pickerBorder}>{picker}</View>}
  </View>;
}

export function PeriodPicker({ label, value, first, last, frequency, onChange }: { label: 'From' | 'To'; value: string; first: string; last: string; frequency: Frequency; onChange: (period: string) => void }) {
  const choices = periodChoices(first, last, frequency);
  const years = [...new Set(choices.map((period) => period.slice(0, 4)))];
  const year = value.slice(0, 4);
  const selectedYearChoices = choices.filter((period) => period.startsWith(`${year}-`));
  const part = value.slice(5);
  const labels = frequency === 'monthly' ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] : ['Quarter 1', 'Quarter 2', 'Quarter 3', 'Quarter 4'];
  function changeYear(nextYear: string) {
    const available = choices.filter((period) => period.startsWith(`${nextYear}-`));
    const desired = `${nextYear}-${part}`;
    const desiredIndex = periodIndex(desired, frequency)!;
    const nearest = available.reduce((best, candidate) => Math.abs(periodIndex(candidate, frequency)! - desiredIndex) < Math.abs(periodIndex(best, frequency)! - desiredIndex) ? candidate : best);
    onChange(nearest);
  }
  return <View style={styles.group}>
    <Choice label={`${label} year`} value={year} options={years.map((item) => ({ value: item, label: item }))} onChange={changeYear} />
    <Choice label={`${label} ${frequency === 'monthly' ? 'month' : 'quarter'}`} value={part} options={selectedYearChoices.map((period) => {
      const suffix = period.slice(5);
      const index = frequency === 'monthly' ? Number(suffix) : Number(suffix.slice(1));
      return { value: suffix, label: labels[index - 1] };
    })} onChange={(nextPart) => onChange(`${year}-${nextPart}`)} />
  </View>;
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', gap: 8, flexGrow: 1, flexBasis: 250 },
  choice: { flex: 1, minWidth: 100 },
  label: { color: c.muted, fontWeight: '700', fontSize: 12, marginBottom: 6 },
  pickerBorder: { borderColor: '#a7bbb2', borderWidth: 1, borderRadius: 8, minHeight: 48, justifyContent: 'center', overflow: 'hidden' },
  picker: { color: c.ink, height: Platform.OS === 'ios' ? 210 : 48, width: '100%' },
  iosButton: { borderColor: '#a7bbb2', borderWidth: 1, borderRadius: 8, minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  iosButtonText: { color: c.ink, fontSize: 15 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalContent: { backgroundColor: c.surface, padding: 20, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  modalTitle: { color: c.ink, fontWeight: '700', fontSize: 16 },
  done: { backgroundColor: c.primary, borderRadius: 8, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: '#fff', fontWeight: '700' },
});
