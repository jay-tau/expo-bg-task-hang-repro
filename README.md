# expo-background-task: Android worker waits when BackgroundTaskConsumer.executeTask throws

A blank SDK 57 app (`create-expo-app --template blank-typescript@sdk-57`) with one background task.

On Android, `BackgroundTaskScheduler.runTasks` catches exceptions from `BackgroundTaskConsumer.executeTask`. The catch logs the exception. It doesn't complete that consumer's `CompletableDeferred`. `awaitAll()` then waits until the task's callback completes the deferred or the worker is stopped. While it waits, `runTasks` doesn't reach `scheduleWorker`.

The app triggers this with an R8 loader bug. expo/expo#52109 fixed it in `expo-modules-core` 57.0.25. The app pins `expo-modules-core` to 57.0.24 (`overrides` in `package.json`). It enables minification in release builds (`enableMinifyInReleaseBuilds`). On a background start without the app's JavaScript, `AppLoaderProvider` logs `ClassNotFoundException: RNHeadlessAppLoader`. It returns null. `TaskService.executeTask` has already stored the callback and queued the event. It then throws `NullPointerException` on the null loader. `runTasks` logs `Task failed: null`.

## Files

- `index.ts` defines the task at module scope.
- `App.tsx` registers it with `minimumInterval: 15`.
- `app.json` adds the `expo-background-task` and `expo-build-properties` plugins.

## Steps

Android only, release build. npm.

1. `npm install`
2. `npx expo run:android --variant release` with a device connected. The app shows `Background task registered: true`.
3. Press Home and run `adb shell am kill com.example.bgtaskhang`.
4. In another terminal, run `adb logcat -v time -s BackgroundTaskWork BackgroundTaskScheduler BackgroundTaskConsumer Expo System.err WM-WorkerWrapper JobServiceContext JobScheduler`.
5. The worker can start after its 15-minute delay while a network is connected. To force it, find the job with `adb shell dumpsys jobscheduler | grep -E '^ +JOB #.*com[.]example[.]bgtaskhang/'`. The ID is the number after `/` in `JOB #u0aNNN/<id>`. Run `adb shell cmd jobscheduler run -f com.example.bgtaskhang <id>`. If no `doWork: Running worker` line appears, look up the job again. In my runs, starting the process sometimes changed the job ID (`Job didn't exist in JobStore`). Force the new ID.
6. Keep the app closed while the worker waits.

## Expected

The scheduler logs `Task failed`. `runTasks` schedules the next worker. The worker returns.

## Actual

The scheduler logs `Task failed: null`. The worker then waits. On a Pixel 8 with Android 17, JobScheduler let the job run past its 10-minute minimum. It stopped the job about 12 minutes in. Its job history gives the reason `preempt`. Its quota tracker logged a `timeout-reg` event for the app at the same moment. Another worker run started 240 ms after `doWork: Worker was cancelled`. It failed the same way:

```
19:27:26.277 I/BackgroundTaskWork: doWork: Running worker
19:27:26.278 D/BackgroundTaskConsumer: Executing task 'repro-task'
19:27:26.284 E/Expo    : Cannot initialize app loader. expo.modules.adapters.react.apploader.RNHeadlessAppLoader
19:27:26.288 E/BackgroundTaskScheduler: Task failed: null
19:37:26.223 I/JobServiceContext: Letting b0ed097 #u0a413/3 com.example.bgtaskhang/androidx.work.impl.background.systemjob.SystemJobService continue to run past min execution time
19:39:28.588 I/BackgroundTaskWork: doWork: Worker was cancelled
19:39:28.828 I/BackgroundTaskWork: doWork: Running worker
19:39:28.835 E/BackgroundTaskScheduler: Task failed: null
```

In an earlier run, I opened the app 8 minutes into the wait. `Task successfully finished` and WorkManager `SUCCESS` followed about a second later. This fits the source. `TaskService` keeps the event and callback. It can run the queued event when the app's task manager loads.

## With the fix

I tested the catch-block line from expo/expo#51944, `taskCompletion.complete(Unit)`, on `expo-background-task` 57.0.23. I built the package from source with `expo.autolinking.android.buildFromSource`. The same failure no longer left the worker waiting. The scheduler enqueued the next worker:

```
19:43:13.548 I/BackgroundTaskWork: doWork: Running worker
19:43:13.553 E/Expo    : Cannot initialize app loader. expo.modules.adapters.react.apploader.RNHeadlessAppLoader
19:43:13.554 E/BackgroundTaskScheduler: Task failed: null
19:43:13.564 D/BackgroundTaskScheduler: Enqueuing worker with identifier EXPO_BACKGROUND_WORKER and '15' minutes delay.
19:43:13.602 I/WM-WorkerWrapper: Worker result SUCCESS for Work [ id=a9210a73-124c-43c3-8ca3-f8c5c39fdcb1, tags={ expo.modules.backgroundtask.BackgroundTaskWork } ]
```
