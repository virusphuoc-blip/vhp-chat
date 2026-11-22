import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  type Firestore,
} from 'firebase/firestore'

const env = import.meta.env

export const useEmulator = env.VITE_FIREBASE_EMULATOR === '1'

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
}

const REQUIRED = ['apiKey', 'authDomain', 'projectId', 'appId'] as const

export const missingConfigKeys: string[] = useEmulator
  ? []
  : REQUIRED.filter((k) => !config[k]).map((k) => `VITE_FIREBASE_${k.replace(/[A-Z]/g, (c) => '_' + c).toUpperCase()}`)

export const firebaseConfigured = missingConfigKeys.length === 0

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null

if (firebaseConfigured) {
  app = initializeApp(
    useEmulator
      ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: config.projectId || 'demo-vhp-chat', appId: 'demo' }
      : config,
  )
  auth = getAuth(app)
  db = initializeFirestore(app, { localCache: memoryLocalCache(), experimentalForceLongPolling: true })
  if (useEmulator) {
    const host = window.location.hostname
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
    connectFirestoreEmulator(db, host, 8080)
  }
}

export function getFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!app || !auth || !db) throw new Error('Firebase chưa được cấu hình')
  return { app, auth, db }
}
