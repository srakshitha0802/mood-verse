import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported } from "firebase/analytics";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  inMemoryPersistence,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
} from "firebase/firestore";
import rawFirebaseConfig from "../firebase-applet-config.json";

const env = import.meta.env ?? {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || rawFirebaseConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || rawFirebaseConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || rawFirebaseConfig.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || rawFirebaseConfig.storageBucket,
  messagingSenderId:
    env.VITE_FIREBASE_MESSAGING_SENDER_ID || rawFirebaseConfig.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || rawFirebaseConfig.appId,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || rawFirebaseConfig.measurementId,
};

const rawDatabaseId = (
  env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
  rawFirebaseConfig.firestoreDatabaseId ||
  ""
).trim();
const customDatabaseId =
  rawDatabaseId && rawDatabaseId !== "(default)" ? rawDatabaseId : undefined;

const app = initializeApp(firebaseConfig);

if (
  typeof window !== "undefined" &&
  firebaseConfig.measurementId &&
  env.VITE_ENABLE_ANALYTICS === "true"
) {
  void isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(app);
      }
    })
    .catch(() => {
      // Analytics is optional; ignore when blocked by privacy extensions or offline mode
    });
}

function createFastFirestore(): Firestore {
  try {
    return customDatabaseId
      ? initializeFirestore(
          app,
          {
            localCache: memoryLocalCache(),
            experimentalAutoDetectLongPolling: true,
          },
          customDatabaseId
        )
      : initializeFirestore(app, {
          localCache: memoryLocalCache(),
          experimentalAutoDetectLongPolling: true,
        });
  } catch {
    return customDatabaseId ? getFirestore(app, customDatabaseId) : getFirestore(app);
  }
}

export const db = createFastFirestore();
export const auth = getAuth(app);
if (typeof window !== "undefined") {
  void setPersistence(auth, browserLocalPersistence)
    .catch(() => setPersistence(auth, browserSessionPersistence))
    .catch(() => setPersistence(auth, inMemoryPersistence))
    .catch(() => {
      // Ignore persistence initialization errors in restricted sandboxes
    });
}
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle() {
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function consumeGoogleRedirectResult() {
  return getRedirectResult(auth);
}

export async function createAccountWithEmail(
  displayName: string,
  email: string,
  password: string,
  wellnessGoal?: string
) {
  const credential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  const cleanName = displayName.trim().slice(0, 120);
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName });
  }
  if (wellnessGoal?.trim()) {
    try {
      localStorage.setItem(
        `moodverse_pending_goal_${credential.user.uid}`,
        wellnessGoal.trim().slice(0, 200)
      );
    } catch {
      // ignore storage restrictions
    }
  }
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // Non-blocking: user can resend verification from inside the app
  }
  return credential;
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function sendPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail() {
  if (!auth.currentUser) return;
  await sendEmailVerification(auth.currentUser);
}

export async function refreshVerifiedStatus(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return Boolean(auth.currentUser.emailVerified);
}

export async function signOutUser() {
  return signOut(auth);
}

export async function reauthenticateWithGoogle() {
  if (!auth.currentUser) throw new Error("No signed-in user.");
  return reauthenticateWithPopup(auth.currentUser, googleProvider);
}

export async function reauthenticateWithPassword(password: string) {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error("No email account signed in.");
  }
  const credential = EmailAuthProvider.credential(user.email, password);
  return reauthenticateWithCredential(user, credential);
}

export async function deleteCurrentFirebaseAccount() {
  if (!auth.currentUser) throw new Error("No signed-in user.");
  await deleteUser(auth.currentUser);
}
