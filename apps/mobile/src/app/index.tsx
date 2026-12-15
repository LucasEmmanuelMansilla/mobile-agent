import { StyleSheet, Text, View } from 'react-native';

// Placeholder home screen. Colors are hard-coded until packages/design-tokens exists.
export default function Home() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Baqueano</Text>
      <Text style={styles.subtitle}>Fase 0 · el agente todavía no está conectado</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A0B0D',
    gap: 8,
  },
  title: { color: '#FFB224', fontSize: 28, fontWeight: '600' },
  subtitle: { color: '#9AA0A8', fontSize: 14 },
});
