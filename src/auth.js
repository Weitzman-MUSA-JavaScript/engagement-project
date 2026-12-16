import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, local } from './backend.js';

export function watchAccount(onChange, onError) {
  if (local) {
    function readProfile() {
      const uid = localStorage.getItem('assembly-profile');
      onChange(uid, uid === 'reviewer');
    }
    readProfile();
    window.addEventListener('profile-change', readProfile);
    return () => window.removeEventListener('profile-change', readProfile);
  }

  return onAuthStateChanged(auth, async (user) => {
    onChange(user?.uid, false);
    if (!user) return;
    try {
      const role = await getDoc(doc(db, 'reviewers', user.uid));
      if (auth.currentUser?.uid === user.uid && role.exists()) onChange(user.uid, true);
    } catch {
      onError('Unable to check reviewer access. Sign in again to retry.');
    }
  });
}

export async function signIn(email, password, register) {
  if (local) {
    localStorage.setItem('assembly-profile', email);
    window.dispatchEvent(new Event('profile-change'));
  } else if (register) {
    await createUserWithEmailAndPassword(auth, email, password);
  } else {
    await signInWithEmailAndPassword(auth, email, password);
  }
}

export async function logOut() {
  if (local) {
    localStorage.removeItem('assembly-profile');
    window.dispatchEvent(new Event('profile-change'));
  } else {
    await signOut(auth);
  }
}
