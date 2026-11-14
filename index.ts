import { registerRootComponent } from 'expo';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import App from './App';

export const TASK_NAME = 'repro-task';

// Defined at module scope, so a headless launch finds it before anything renders.
TaskManager.defineTask(TASK_NAME, async () => {
  console.log('[repro] task ran');
  return BackgroundTask.BackgroundTaskResult.Success;
});

registerRootComponent(App);
