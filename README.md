# Dukaanzaar POS — Android development build

Open this folder in Android Studio with JDK 17, Gradle 8.9 and Android SDK 35.
Sync Gradle, then run the app on an Android phone. For command-line builds,
use an installed Gradle 8.9 and run `./gradlew assembleDebug`.

Set the shop name under More. Add stock in pieces or grams. Weighted items
use a selling and cost rate per kilogram. Add items on the Sale tab and
save. Stock reduction and receipt creation happen in one SQLite transaction.
Hisaab shows cumulative gross profit before expenses. The app stores data
locally and starts with an empty catalog.

Printing uses Bluetooth Classic SPP and plain ASCII ESC/POS. Pair the
printer in Android settings, open a saved receipt and choose Print. A
physical printer test is required for each device model and encoding.

## Web / Backend Startup & Migration

For Phase B/C/D backend synchronization, Dukaanzaar pushes its `outbox` records via a `WorkManager` job (`SyncWorker`).
The endpoint default is `http://10.0.2.2:3000/api/sync`.

**Safe Environment Configuration Example (Sandbox):**
```env
PORT=3000
NODE_ENV=sandbox
DB_HOST=localhost
DB_USER=dukaanzaar_sandbox
DB_PASS=local_dev_only_pass
JWT_SECRET=super_secret_offline_testing_key
STRIPE_SANDBOX_KEY=sk_test_...
JAZZCASH_MERCHANT_ID=sandbox_merchant
```

To run the local backend mock:
1. `npm install` inside the backend directory.
2. `npm run dev` to start the mock server on port 3000.
3. The Android emulator will automatically connect to `10.0.2.2:3000`.

**Data Backup and Restore:**
The entire state is stored in `dukaanzaar.db` in the app's internal databases directory. 
To backup, pull the database via ADB:
`adb shell run-as pk.dukaanzaar.pos cat databases/dukaanzaar.db > dukaanzaar_backup.db`
To restore, push it back. Schema migrations (v1 -> v6) are applied automatically on startup and heavily tested against data loss via `StoreTest.java`.
