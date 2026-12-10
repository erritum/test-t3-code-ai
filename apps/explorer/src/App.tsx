import React, { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import data from '../data/cpi.json';
import { missingQuarters, observationsCsv, quarterIndex, selectRange, type Snapshot } from '../../../packages/core/src/domain';
import { Chart } from './Chart';
import { colours as c } from './tokens';

const snapshot: Snapshot = data;
const observations = snapshot.observations;
const first = observations[0].period;
const last = observations[observations.length - 1].period;
const latest = observations[observations.length - 1];
const format = (value: number | null) => value === null ? 'Not available' : new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 }).format(value);
const sourcePage = 'https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia';
const sourceTerms = 'https://www.abs.gov.au/website-privacy-copyright-and-disclaimer#copyright-and-creative-commons';

function initialView() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return { detail: false, start: first, end: last, message: '' };
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('series');
  const start = params.get('start') || first;
  const end = params.get('end') || last;
  const valid = quarterIndex(start) !== null && quarterIndex(end) !== null && start <= end && start >= first && end <= last;
  if ((requested && requested !== snapshot.seriesKey) || !valid) return { detail: false, start: first, end: last, message: 'That chart link is invalid or unavailable. Showing the catalogue instead.' };
  return { detail: requested === snapshot.seriesKey, start, end, message: '' };
}

function Button({ label, onPress, secondary = false }: { label: string; onPress: () => void; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, pressed && { opacity: 0.75 }]}><Text style={[styles.buttonText, secondary && styles.buttonSecondaryText]}>{label}</Text></Pressable>;
}

function Link({ label, url }: { label: string; url: string }) {
  return <Text accessibilityRole="link" onPress={() => { void Linking.openURL(url); }} style={styles.link}>{label} ↗</Text>;
}

export default function App() {
  const [initial] = useState(initialView);
  const [detail, setDetail] = useState(initial.detail);
  const [query, setQuery] = useState('');
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [draftStart, setDraftStart] = useState(initial.start);
  const [draftEnd, setDraftEnd] = useState(initial.end);
  const [message, setMessage] = useState(initial.message);
  const [showTable, setShowTable] = useState(false);
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const filtered = selectRange(observations, start, end);
  const flagged = observations.filter((item) => item.status || item.comment || item.value === null).length;
  const missing = missingQuarters(observations);
  const matches = 'consumer price index cpi inflation prices all groups australia quarterly index numbers economy'.includes(query.trim().toLowerCase());

  function navigateDetail(show: boolean, nextStart = start, nextEnd = end) {
    setDetail(show);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.search = '';
      if (show) {
        url.searchParams.set('series', snapshot.seriesKey);
        url.searchParams.set('start', nextStart);
        url.searchParams.set('end', nextEnd);
      }
      window.history.replaceState(null, '', url);
    }
  }

  function applyRange(nextStart: string, nextEnd: string) {
    if (quarterIndex(nextStart) === null || quarterIndex(nextEnd) === null || nextStart > nextEnd || nextStart < first || nextEnd > last) {
      setMessage(`Enter quarters as YYYY-Q1 to YYYY-Q4, within ${first} to ${last}, with the start before the end.`);
      return;
    }
    setStart(nextStart); setEnd(nextEnd); setDraftStart(nextStart); setDraftEnd(nextEnd); setMessage('');
    navigateDetail(true, nextStart, nextEnd);
  }

  function download() {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const blob = new Blob([observationsCsv(snapshot, filtered)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'abs-cpi-observations.csv'; anchor.click(); URL.revokeObjectURL(url);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage('Chart link copied. It opens this series and range on the web.');
    } catch {
      setMessage('Could not copy automatically. Copy the address from your browser instead.');
    }
  }

  return <View style={styles.root}>
    <StatusBar style="dark" />
    <View style={styles.header}>
      <View style={styles.brandMark}><Text style={styles.brandMarkText}>▥</Text></View>
      <View style={{ flex: 1 }}><Text style={styles.brand}>STATISTICS EXPLORER</Text><Text style={styles.brandSub}>A clearer view of Australian data</Text></View>
      {!compact && <Text style={styles.headerNote}>An independent project · ABS data</Text>}
    </View>
    <View style={styles.layout}>
      {!compact && <View style={styles.sidebar}>
        <Text style={styles.sidebarLabel}>EXPLORE</Text>
        <Pressable accessibilityRole="button" onPress={() => { navigateDetail(false); setMessage(''); }} style={styles.navActive}><Text style={styles.navText}>⌕   Discover</Text></Pressable>
        <View style={{ flex: 1 }} />
        <Text style={styles.sidebarLabel}>ABOUT THIS PROJECT</Text>
        <Text style={styles.sidebarCopy}>A small, independent explorer of official ABS data. Built for curiosity, not conclusions.</Text>
      </View>}
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.main, compact && styles.mainCompact]} keyboardShouldPersistTaps="handled">
        <View style={styles.breadcrumb}><Text style={styles.breadcrumbText}>EXPLORER  /  {detail ? 'SERIES DETAIL' : 'DISCOVER'}</Text></View>
        {message ? <View style={styles.notice}><Text accessibilityLiveRegion="polite" style={styles.noticeText}>{message}</Text></View> : null}
        {!detail ? <>
          <Text style={styles.eyebrow}>THE DATA, IN CONTEXT</Text>
          <Text accessibilityRole="header" style={styles.headline}>Find the story in{compact ? ' ' : '\n'}the numbers.</Text>
          <Text style={styles.intro}>Explore Australian Bureau of Statistics data, understand what it measures, and see how it changes over time.</Text>
          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>⌕</Text>
            <TextInput accessibilityLabel="Search statistics" placeholder="Search statistics, e.g. CPI or inflation" placeholderTextColor="#687d7a" value={query} onChangeText={setQuery} style={styles.searchInput} />
          </View>
          <View style={styles.sectionHeader}><View><Text style={styles.sectionKicker}>YOUR STARTING POINT</Text><Text accessibilityRole="header" style={styles.sectionTitle}>Explore the catalogue</Text></View><Text style={styles.count}>{matches ? '1 statistic' : '0 statistics'}</Text></View>
          <Text style={styles.bodyMuted}>This first release covers one CPI series. More ABS collections are not yet catalogued.</Text>
          {matches ? <Pressable accessibilityRole="button" accessibilityLabel="Open Consumer Price Index, all groups, Australia" onPress={() => { setMessage(''); navigateDetail(true); }} style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}>
            <View style={styles.cardTop}><Text style={styles.pill}>PRICES & INFLATION</Text><Text style={styles.cardArrow}>↗</Text></View>
            <Text style={styles.cardTitle}>Consumer Price Index</Text>
            <Text style={styles.cardDescription}>All groups · Australia · Original</Text>
            <View style={styles.cardDivider} />
            <View style={styles.facts}><View><Text style={styles.factLabel}>LATEST AVAILABLE</Text><Text style={styles.factValue}>{format(latest.value)} <Text style={styles.factUnit}>index points</Text></Text><Text style={styles.factSmall}>{latest.period}</Text></View><View><Text style={styles.factLabel}>RETURNED COVERAGE</Text><Text style={styles.factValueSmall}>{first} – {last}</Text><Text style={styles.factSmall}>Quarterly</Text></View></View>
            <Text style={styles.cardAction}>Explore this statistic  →</Text>
          </Pressable> : <View style={styles.empty}><Text style={styles.cardTitle}>No matching statistics</Text><Text style={styles.bodyMuted}>Try “CPI”, “prices” or “inflation”. Only one series is available in this prototype.</Text><Button label="Clear search" secondary onPress={() => setQuery('')} /></View>}
          <View style={styles.infoBand}><Text style={styles.infoTitle}>A note on coverage</Text><Text style={styles.infoCopy}>This is a bounded preview, not a complete catalogue. The ABS API is a beta service and may not contain the latest release or every historical record.</Text></View>
        </> : <>
          <Pressable accessibilityRole="button" onPress={() => { navigateDetail(false); setMessage(''); }} style={styles.back}><Text style={styles.backText}>←  Back to discover</Text></Pressable>
          <Text style={styles.eyebrow}>PRICES & INFLATION  /  CPI</Text>
          <Text accessibilityRole="header" style={styles.detailTitle}>Consumer Price Index</Text>
          <Text style={styles.intro}>All groups CPI · Australia · Original</Text>
          <View style={styles.detailFacts}>
            <View style={styles.detailFact}><Text style={styles.factLabel}>LATEST AVAILABLE</Text><Text style={styles.bigNumber}>{format(latest.value)}</Text><Text style={styles.factSmall}>index points · {latest.period}</Text></View>
            <View style={styles.detailFact}><Text style={styles.factLabel}>RETURNED COVERAGE</Text><Text style={styles.metaValue}>{first} – {last}</Text><Text style={styles.factSmall}>Quarterly observations</Text></View>
            <View style={styles.detailFact}><Text style={styles.factLabel}>REFERENCE BASE</Text><Text style={styles.metaValue}>{latest.attributes.BASE_PERIOD.split(': ').slice(1).join(': ') || 'Not supplied'}</Text><Text style={styles.factSmall}>Index numbers</Text></View>
          </View>
          <View style={styles.chartCard}>
            <View style={styles.chartHeading}><View><Text style={styles.sectionKicker}>THE LONG VIEW</Text><Text accessibilityRole="header" style={styles.sectionTitle}>How it has changed</Text><Text style={styles.bodyMuted}>Index numbers · quarterly · vertical axis starts at zero</Text></View><Text style={styles.chartBadge}>ABS CPI</Text></View>
            <View style={styles.rangeHeader}><Text style={styles.rangeTitle}>Choose a time range</Text><Button label="Full returned range" secondary onPress={() => applyRange(first, last)} /></View>
            <View style={styles.rangeRow}><View style={styles.rangeField}><Text style={styles.label}>From quarter</Text><TextInput accessibilityLabel="From quarter" value={draftStart} onChangeText={setDraftStart} autoCapitalize="characters" style={styles.input} /></View><View style={styles.rangeField}><Text style={styles.label}>To quarter</Text><TextInput accessibilityLabel="To quarter" value={draftEnd} onChangeText={setDraftEnd} autoCapitalize="characters" style={styles.input} /></View><Button label="Apply range" onPress={() => applyRange(draftStart.trim().toUpperCase(), draftEnd.trim().toUpperCase())} /></View>
            <Chart observations={filtered} />
            <Text style={styles.chartCaption}>Source: Australian Bureau of Statistics, CPI dataflow {snapshot.dataflow}. Lines do not bridge missing or flagged observations. {filtered.length} observations shown.</Text>
            <View style={styles.actions}><Button label={showTable ? 'Hide data table' : 'Show data table'} secondary onPress={() => setShowTable(!showTable)} />{Platform.OS === 'web' && <><Button label="Download CSV" secondary onPress={download} /><Button label="Copy chart link" secondary onPress={() => { void copyLink(); }} /></>}</View>
            {showTable && <View style={styles.table}><Text accessibilityRole="header" style={styles.tableTitle}>Observations in selected range</Text><Text style={styles.bodyMuted}>Period · index number · status / comment</Text>{filtered.length === 0 ? <Text style={styles.bodyMuted}>No observations in this range.</Text> : filtered.map((item) => <View key={item.period} style={styles.tableRow} accessible accessibilityLabel={`${item.period}: ${format(item.value)} index points. ${item.status || 'No status flag'}. ${item.comment}`}><Text style={styles.tablePeriod}>{item.period}</Text><Text style={styles.tableValue}>{format(item.value)}</Text><Text style={styles.tableFlag}>{[item.status, item.comment].filter(Boolean).join(' · ') || '—'}</Text></View>)}</View>}
          </View>
          <View style={styles.infoBand}><Text accessibilityRole="header" style={styles.infoTitle}>Coverage & data quality</Text><Text style={styles.infoCopy}>The API returned {observations.length} observations from {first} to {last}. Earlier availability is unknown; this is not a claim about when records began. {missing} missing quarters within the returned range; {flagged} observations have a status, comment or missing value. Flags are shown in the table; flagged values are not connected on the chart. Values may be revised. The ABS API is beta and may not be up to date.</Text><Text style={styles.infoCopy}>Snapshot retrieved {new Date(snapshot.retrievedAt).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', timeZoneName: 'short' })}. Refresh requires a new app build.</Text></View>
          <View style={styles.metadata}><Text accessibilityRole="header" style={styles.sectionTitle}>About this series</Text><Text style={styles.bodyMuted}>An index tracks price changes relative to a reference period, rather than the dollar cost of a basket. The ABS may change the reference base or revise published observations.</Text><Text style={styles.metadataLine}>Dataflow: {snapshot.dataflow} · Series key: {snapshot.seriesKey}</Text>{Object.entries(snapshot.dimensions).map(([name, value]) => <Text key={name} style={styles.metadataLine}>{name}: {value}</Text>)}<Text style={styles.metadataLine}>Unit: {latest.attributes.UNIT_MEASURE} · Multiplier: not supplied in this extract</Text><Link label="ABS CPI release and definitions" url={sourcePage} /><Link label="View source API request" url={snapshot.requestUrl} /></View>
        </>}
        <View style={styles.footer}><Text style={styles.footerText}>Data: Australian Bureau of Statistics. This independent project is not affiliated with or endorsed by the ABS.</Text><Link label="ABS copyright and attribution" url={sourceTerms} /></View>
      </ScrollView>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  header: { minHeight: 76, paddingHorizontal: 24, backgroundColor: c.surface, borderBottomWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandMark: { width: 40, height: 40, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: '#fff', fontSize: 24, fontWeight: '700' },
  brand: { color: c.ink, fontSize: 12, fontWeight: '800', letterSpacing: 1.3 },
  brandSub: { color: c.muted, fontSize: 12, marginTop: 2 },
  headerNote: { color: c.muted, fontSize: 12 },
  layout: { flex: 1, flexDirection: 'row' },
  sidebar: { width: 230, backgroundColor: c.surface, borderRightWidth: 1, borderColor: c.border, padding: 24 },
  sidebarLabel: { color: c.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.4, marginBottom: 14 },
  sidebarCopy: { color: c.muted, fontSize: 13, lineHeight: 20, marginBottom: 12 },
  navActive: { padding: 14, minHeight: 48, borderRadius: 10, backgroundColor: c.pale },
  navText: { color: c.primaryDark, fontWeight: '700', fontSize: 15 },
  scroll: { flex: 1 }, main: { paddingVertical: 35, paddingHorizontal: 48, width: '100%', maxWidth: 1240, alignSelf: 'center' }, mainCompact: { paddingHorizontal: 20, paddingVertical: 24 },
  breadcrumb: { marginBottom: 32 }, breadcrumbText: { color: c.muted, fontWeight: '700', fontSize: 10, letterSpacing: 1.4 },
  eyebrow: { color: c.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.7, marginBottom: 12 },
  headline: { color: c.ink, fontSize: 48, lineHeight: 55, letterSpacing: -1.5, fontWeight: '700', maxWidth: 700 },
  detailTitle: { color: c.ink, fontSize: 38, lineHeight: 46, fontWeight: '700', letterSpacing: -1 },
  intro: { color: c.muted, fontSize: 16, lineHeight: 25, maxWidth: 620, marginTop: 14, marginBottom: 28 },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: 12, borderColor: '#b9cbc4', borderWidth: 1, minHeight: 60, maxWidth: 720, paddingHorizontal: 18, marginBottom: 42 },
  searchIcon: { fontSize: 28, color: c.primary, marginRight: 12 }, searchInput: { flex: 1, color: c.ink, fontSize: 16, minHeight: 48 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, marginBottom: 8 },
  sectionKicker: { color: c.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.4, marginBottom: 7 },
  sectionTitle: { color: c.ink, fontSize: 23, fontWeight: '700', lineHeight: 30 }, count: { color: c.muted, fontSize: 13 },
  bodyMuted: { color: c.muted, fontSize: 14, lineHeight: 22 },
  card: { marginTop: 20, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 24, maxWidth: 720 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  pill: { backgroundColor: c.pale, color: c.primary, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, overflow: 'hidden', fontSize: 10, letterSpacing: 1, fontWeight: '800' },
  cardArrow: { color: c.primary, fontSize: 22 }, cardTitle: { color: c.ink, fontSize: 23, fontWeight: '700' }, cardDescription: { color: c.muted, marginTop: 6, fontSize: 14 },
  cardDivider: { height: 1, backgroundColor: c.border, marginVertical: 22 }, facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 40 },
  factLabel: { color: c.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginBottom: 8 }, factValue: { color: c.ink, fontSize: 24, fontWeight: '700' }, factValueSmall: { color: c.ink, fontSize: 17, fontWeight: '700' }, factUnit: { color: c.muted, fontSize: 12, fontWeight: '400' }, factSmall: { color: c.muted, fontSize: 13, marginTop: 5 }, cardAction: { color: c.primary, fontWeight: '700', marginTop: 24 },
  empty: { backgroundColor: c.surface, padding: 24, borderRadius: 16, gap: 12, marginTop: 20, maxWidth: 720 },
  infoBand: { backgroundColor: c.pale, borderRadius: 12, padding: 22, marginTop: 28, maxWidth: 900 }, infoTitle: { color: c.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 7 }, infoCopy: { color: c.primaryDark, fontSize: 14, lineHeight: 22, marginTop: 5 },
  back: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', marginBottom: 18 }, backText: { color: c.primary, fontWeight: '700' },
  detailFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 28, marginBottom: 32 }, detailFact: { minWidth: 175 }, bigNumber: { color: c.ink, fontSize: 32, fontWeight: '700' }, metaValue: { color: c.ink, fontWeight: '700', fontSize: 17 },
  chartCard: { backgroundColor: c.surface, borderRadius: 16, borderColor: c.border, borderWidth: 1, padding: 24, maxWidth: 900 }, chartHeading: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }, chartBadge: { color: c.primary, backgroundColor: c.pale, padding: 8, borderRadius: 8, fontWeight: '700', fontSize: 11, alignSelf: 'flex-start', overflow: 'hidden' },
  rangeHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 26 }, rangeTitle: { color: c.ink, fontWeight: '700', fontSize: 14 }, rangeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', marginTop: 12, marginBottom: 18 }, rangeField: { minWidth: 120, flexGrow: 1 }, label: { color: c.muted, fontWeight: '700', fontSize: 12, marginBottom: 6 }, input: { borderColor: '#a7bbb2', borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, color: c.ink, height: 48, fontSize: 15 },
  button: { minHeight: 48, backgroundColor: c.primary, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 9, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' }, buttonSecondary: { backgroundColor: c.surface, borderWidth: 1, borderColor: '#a7bbb2' }, buttonText: { color: '#fff', fontWeight: '700', fontSize: 13 }, buttonSecondaryText: { color: c.primaryDark },
  chartCaption: { color: c.muted, fontSize: 12, lineHeight: 19, marginTop: 8 }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  table: { marginTop: 28 }, tableTitle: { color: c.ink, fontWeight: '700', fontSize: 18, marginBottom: 6 }, tableRow: { borderBottomColor: c.border, borderBottomWidth: 1, paddingVertical: 12, flexDirection: 'row', gap: 10 }, tablePeriod: { color: c.ink, width: 82, fontWeight: '600' }, tableValue: { color: c.ink, width: 90 }, tableFlag: { color: c.muted, flex: 1 },
  metadata: { maxWidth: 900, marginTop: 36, gap: 8 }, metadataLine: { color: c.muted, fontSize: 13, lineHeight: 20 }, link: { color: c.primary, textDecorationLine: 'underline', fontSize: 14, lineHeight: 24, alignSelf: 'flex-start', marginTop: 6 },
  footer: { borderTopColor: c.border, borderTopWidth: 1, marginTop: 50, paddingTop: 20, paddingBottom: 30 }, footerText: { color: c.muted, fontSize: 12, lineHeight: 19 },
  notice: { backgroundColor: c.warning, borderRadius: 8, padding: 14, marginBottom: 20 }, noticeText: { color: c.amber, fontSize: 14, lineHeight: 21 },
});
