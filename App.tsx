import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

const TASK_NAME = 'repro-task';

export default function App() {
  const [registered, setRegistered] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      if (!(await TaskManager.isTaskRegisteredAsync(TASK_NAME))) {
        await BackgroundTask.registerTaskAsync(TASK_NAME, { minimumInterval: 15 });
      }
      setRegistered(await TaskManager.isTaskRegisteredAsync(TASK_NAME));
    })();
  }, []);

  return (
    <View style={styles.container}>
      <Text>Background task registered: {String(registered)}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
