// App.js
// Dream Journal MVP built for Expo React Native in one file
// Features: capture text, store locally, auto summarize and tag, list entries, view and delete, insights, export JSON

import React, { useEffect, useMemo, useRef, useState } from "react";
import { SafeAreaView, View, Text, TextInput, TouchableOpacity, FlatList, Alert, Share, ScrollView, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";

// Simple style helper
const S = {
  screen: { flex: 1, backgroundColor: "#0b0f1a" },
  pad: { padding: 16 },
  title: { color: "#E5E7EB", fontSize: 24, fontWeight: "700", marginBottom: 8 },
  subtitle: { color: "#9CA3AF", fontSize: 14, marginBottom: 12 },
  label: { color: "#C7D2FE", fontSize: 12, marginBottom: 6 },
  input: { backgroundColor: "#111827", color: "#E5E7EB", padding: 12, borderRadius: 12, minHeight: 120, textAlignVertical: "top", borderWidth: 1, borderColor: "#1F2937" },
  row: { flexDirection: "row", alignItems: "center" },
  btn: { backgroundColor: "#4F46E5", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  btnGhost: { backgroundColor: "#111827", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: "#374151" },
  btnText: { color: "white", fontWeight: "700" },
  chip: { backgroundColor: "#111827", borderWidth: 1, borderColor: "#374151", paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, marginRight: 8, marginBottom: 8 },
  chipText: { color: "#9CA3AF", fontSize: 12 },
  card: { backgroundColor: "#0f1525", borderWidth: 1, borderColor: "#1F2937", padding: 16, borderRadius: 16, marginBottom: 12 },
  cardTitle: { color: "#F3F4F6", fontSize: 16, fontWeight: "700", marginBottom: 6 },
  cardMeta: { color: "#9CA3AF", fontSize: 12, marginBottom: 6 },
  small: { color: "#9CA3AF", fontSize: 12 },
};

// Emotion lexicon and simple entity lists
const EMOTION_WORDS = {
  joy: ["happy","joy","delight","laugh","smile","love","fun","excited","bright","play"],
  calm: ["calm","peace","quiet","soft","slow","gentle","still","relax"],
  fear: ["fear","scared","afraid","chase","monster","dark","hide","run","panic","anxious","anxiety"],
  anger: ["angry","mad","rage","yell","fight","hit","argue","annoy"],
  sadness: ["sad","cry","alone","loss","miss","blue","down"],
  surprise: ["surprise","shock","sudden","unexpected","wow","burst"],
};

const ENTITY_LISTS = {
  transport: ["bus","train","car","plane","flight","uber","subway","boat","bike"],
  animals: ["dog","cat","bird","horse","fish","snake","spider","lion","tiger","bear"],
  places: ["school","home","house","apartment","office","beach","park","forest","hallway","airport","hotel","classroom"],
  colors: ["red","blue","green","yellow","purple","pink","black","white","orange"],
  people: ["mom","dad","mother","father","sister","brother","friend","teacher","boss","child","baby"],
};

const STOP = new Set(["the","a","an","and","or","but","with","without","for","of","to","in","on","at","by","from","as","that","this","it","was","were","is","are","be","been","am","i","me","my","we","our","you","your","they","their"]);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function countEmotions(tokens) {
  const scores = { joy: 0, calm: 0, fear: 0, anger: 0, sadness: 0, surprise: 0 };
  tokens.forEach(t => {
    for (const k of Object.keys(EMOTION_WORDS)) {
      if (EMOTION_WORDS[k].includes(t)) scores[k]++;
    }
  });
  return scores;
}

function extractEntities(tokens) {
  const found = {};
  for (const [type, list] of Object.entries(ENTITY_LISTS)) {
    found[type] = [];
  }
  tokens.forEach(t => {
    for (const [type, list] of Object.entries(ENTITY_LISTS)) {
      if (list.includes(t) && !found[type].includes(t)) found[type].push(t);
    }
  });
  return found;
}

function topKeywords(tokens, max = 5) {
  const counts = new Map();
  for (const t of tokens) {
    if (STOP.has(t)) continue;
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  const arr = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  return arr.slice(0, max).map(([w]) => w);
}

function summarize(text) {
  const tokens = tokenize(text);
  const ents = extractEntities(tokens);
  const emos = countEmotions(tokens);
  const keys = topKeywords(tokens, 5);

  const topEmotion = Object.entries(emos).sort((a, b) => b[1] - a[1])[0];
  const tone = topEmotion && topEmotion[1] > 0 ? topEmotion[0] : "neutral";

  const one = `Tone ${tone}. Keywords ${keys.join(", ")}.`;
  const entitiesFlat = Object.entries(ents)
    .filter(([, v]) => v.length)
    .map(([k, v]) => `${k}: ${v.join(" ")}`)
    .join("; ");
  const two = entitiesFlat ? `Entities ${entitiesFlat}.` : "";

  const tags = Array.from(new Set([tone, ...keys, ...Object.values(ents).flat()]));
  return { summary: `${one} ${two}`.trim(), tags, emotions: emos, entities: ents };
}

// Storage helpers
const KEY = "dreams.v1";
async function loadDreams() {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : [];
}
async function saveDreams(list) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

function useDreams() {
  const [dreams, setDreams] = useState([]);
  useEffect(() => {
    loadDreams().then(setDreams);
  }, []);
  const addDream = async (text) => {
    const createdAt = new Date().toISOString();
    const analysis = summarize(text);
    const item = { id: `${Date.now()}`, text, createdAt, ...analysis };
    const next = [item, ...dreams];
    setDreams(next);
    await saveDreams(next);
    return item;
  };
  const removeDream = async (id) => {
    const next = dreams.filter(d => d.id !== id);
    setDreams(next);
    await saveDreams(next);
  };
  const clearAll = async () => {
    setDreams([]);
    await saveDreams([]);
  };
  return { dreams, addDream, removeDream, clearAll };
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString();
}

function Button({ title, onPress, ghost }) {
  return (
    <TouchableOpacity onPress={onPress} style={[ghost ? S.btnGhost : S.btn, { marginRight: 10 }]}>
      <Text style={S.btnText}>{title}</Text>
    </TouchableOpacity>
  );
}

function Chip({ text }) {
  return (
    <View style={S.chip}><Text style={S.chipText}>{text}</Text></View>
  );
}

function CaptureScreen({ onSaved }) {
  const [text, setText] = useState("");
  return (
    <SafeAreaView style={S.screen}>
      <ScrollView contentContainerStyle={[S.pad]}>        
        <Text style={S.title}>Capture</Text>
        <Text style={S.subtitle}>Type a quick note right after waking. Save in one tap. Analysis runs automatically.</Text>
        <Text style={S.label}>Your dream</Text>
        <TextInput
          style={S.input}
          placeholderTextColor="#6B7280"
          placeholder="I was running down a long hallway and missed a bus while my dog watched..."
          value={text}
          multiline
          onChangeText={setText}
        />
        <View style={[S.row, { marginTop: 12 }]}>
          <Button title="Save" onPress={() => {
            const t = text.trim();
            if (!t) return Alert.alert("Nothing to save", "Write a few words first");
            onSaved(t);
            setText("");
          }} />
          <Button title="Clear" ghost onPress={() => setText("")} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function JournalScreen({ dreams, onOpen, onDelete }) {
  return (
    <SafeAreaView style={S.screen}>
      <View style={S.pad}>
        <Text style={S.title}>Journal</Text>
        {dreams.length === 0 ? (
          <Text style={S.subtitle}>No entries yet. Capture your first dream.</Text>
        ) : null}
      </View>
      <FlatList
        contentContainerStyle={S.pad}
        data={dreams}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={S.card} onPress={() => onOpen(item)}>
            <Text style={S.cardTitle}>{new Date(item.createdAt).toDateString()}</Text>
            <Text style={S.cardMeta}>{formatDate(item.createdAt)}</Text>
            <Text style={{ color: "#D1D5DB", marginBottom: 8 }} numberOfLines={3}>{item.text}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {item.tags.slice(0, 6).map(t => <Chip key={t} text={t} />)}
            </View>
            <View style={[S.row, { marginTop: 10 }]}>
              <Button title="Open" onPress={() => onOpen(item)} />
              <Button title="Delete" ghost onPress={() => onDelete(item.id)} />
            </View>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

function DetailScreen({ item, onBack, onDelete }) {
  if (!item) return null;
  const emoPairs = Object.entries(item.emotions);
  return (
    <SafeAreaView style={S.screen}>
      <ScrollView contentContainerStyle={S.pad}>
        <Button title="Back" ghost onPress={onBack} />
        <Text style={[S.title, { marginTop: 10 }]}>Entry</Text>
        <Text style={S.subtitle}>{formatDate(item.createdAt)}</Text>
        <View style={S.card}>
          <Text style={{ color: "#E5E7EB", fontSize: 16, marginBottom: 8 }}>{item.text}</Text>
          <Text style={S.small}>{item.summary}</Text>
        </View>
        <Text style={S.label}>Tags</Text>
        <View style={[S.row, { flexWrap: "wrap", marginBottom: 12 }]}>
          {item.tags.map(t => <Chip key={t} text={t} />)}
        </View>
        <Text style={S.label}>Emotions</Text>
        <View style={[S.row, { flexWrap: "wrap", marginBottom: 12 }]}>
          {emoPairs.map(([k, v]) => <Chip key={k} text={`${k} ${v}`} />)}
        </View>
        <Text style={S.label}>Entities</Text>
        {Object.entries(item.entities).map(([k, v]) => (
          <Text key={k} style={S.small}>{k}: {v.join(" ") || "none"}</Text>
        ))}
        <View style={[S.row, { marginTop: 16 }]}>
          <Button title="Delete" ghost onPress={() => onDelete(item.id)} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function InsightsScreen({ dreams }) {
  const stats = useMemo(() => {
    const total = dreams.length;
    const emotionTotals = { joy: 0, calm: 0, fear: 0, anger: 0, sadness: 0, surprise: 0 };
    const tagCounts = new Map();
    dreams.forEach(d => {
      for (const [k, v] of Object.entries(d.emotions)) emotionTotals[k] += v;
      d.tags.forEach(t => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
    });
    const topTags = Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const strongestEmotion = Object.entries(emotionTotals).sort((a, b) => b[1] - a[1])[0];
    return { total, emotionTotals, topTags, strongestEmotion };
  }, [dreams]);

  return (
    <SafeAreaView style={S.screen}>
      <ScrollView contentContainerStyle={S.pad}>
        <Text style={S.title}>Insights</Text>
        <View style={S.card}>
          <Text style={S.cardTitle}>Overview</Text>
          <Text style={S.small}>Entries {stats.total}</Text>
          <Text style={S.small}>Strongest emotion {stats.strongestEmotion ? `${stats.strongestEmotion[0]} ${stats.strongestEmotion[1]}` : "none"}</Text>
        </View>
        <View style={S.card}>
          <Text style={S.cardTitle}>Top tags</Text>
          <View style={[S.row, { flexWrap: "wrap" }]}>
            {stats.topTags.length === 0 ? <Text style={S.small}>None yet</Text> : stats.topTags.map(([t, n]) => <Chip key={t} text={`${t} ${n}`} />)}
          </View>
        </View>
        <View style={S.card}>
          <Text style={S.cardTitle}>Emotion totals</Text>
          <View style={[S.row, { flexWrap: "wrap" }]}>
            {Object.entries(stats.emotionTotals).map(([k, v]) => <Chip key={k} text={`${k} ${v}`} />)}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingsScreen({ onExport, onClear }) {
  return (
    <SafeAreaView style={S.screen}>
      <View style={S.pad}>
        <Text style={S.title}>Settings</Text>
        <Text style={S.subtitle}>Local first. Your entries are saved on this device. You can export or delete at any time.</Text>
        <View style={[S.row, { marginBottom: 12 }]}>
          <Button title="Export JSON" onPress={onExport} />
        </View>
        <View style={[S.row]}>
          <Button title="Delete all" ghost onPress={() => {
            Alert.alert("Delete all entries", "This cannot be undone", [
              { text: "Cancel", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: onClear },
            ]);
          }} />
        </View>
        <View style={[S.card, { marginTop: 16 }]}> 
          <Text style={S.small}>Disclaimer This app is for journaling and self reflection. It is not a medical or mental health device. If you are in crisis please contact your local emergency number or a trusted resource.</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  const { dreams, addDream, removeDream, clearAll } = useDreams();
  const [tab, setTab] = useState("capture");
  const [openItem, setOpenItem] = useState(null);

  async function exportJSON() {
    try {
      const data = JSON.stringify({ exportedAt: new Date().toISOString(), dreams }, null, 2);
      const fileUri = FileSystem.cacheDirectory + `dreams_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, data, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, { mimeType: "application/json" });
      } else {
        await Share.share({ message: data });
      }
    } catch (e) {
      Alert.alert("Export failed", String(e));
    }
  }

  let Screen;
  if (openItem) {
    Screen = <DetailScreen item={openItem} onBack={() => setOpenItem(null)} onDelete={(id) => { removeDream(id); setOpenItem(null); }} />
  } else if (tab === "capture") {
    Screen = <CaptureScreen onSaved={async (t) => { const item = await addDream(t); setTab("journal"); setOpenItem(item); }} />
  } else if (tab === "journal") {
    Screen = <JournalScreen dreams={dreams} onOpen={setOpenItem} onDelete={removeDream} />
  } else if (tab === "insights") {
    Screen = <InsightsScreen dreams={dreams} />
  } else {
    Screen = <SettingsScreen onExport={exportJSON} onClear={clearAll} />
  }

  return (
    <SafeAreaView style={[S.screen, { paddingBottom: 58 }]}>      
      {Screen}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopColor: "#1F2937", backgroundColor: "#0b0f1a", padding: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          <TouchableOpacity onPress={() => setTab("capture")}><Text style={{ color: tab === "capture" ? "#60A5FA" : "#9CA3AF" }}>Capture</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("journal")}><Text style={{ color: tab === "journal" ? "#60A5FA" : "#9CA3AF" }}>Journal</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("insights")}><Text style={{ color: tab === "insights" ? "#60A5FA" : "#9CA3AF" }}>Insights</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("settings")}><Text style={{ color: tab === "settings" ? "#60A5FA" : "#9CA3AF" }}>Settings</Text></TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
