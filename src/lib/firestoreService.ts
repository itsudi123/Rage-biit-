import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  computeLeague,
  computeLevelFromXp,
  getUnlockedIdsForXp,
} from '../data/arenaData.ts';
import type {
  BattleMessageItem,
  BattleMode,
  BattleVerdict,
  FriendshipRecord,
  PrivateUserPrefs,
  PublicProfile,
  RoastIntensity,
  SavedBattle,
  SupportedLanguageCode,
} from '../types/arena.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

function sanitizeId(raw: string, fallback = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  return cleaned || fallback;
}

function sanitizeHandle(name: string, uid: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toLowerCase() || '01';
  const combined = `${base || 'fighter'}_${suffix}`.slice(0, 30);
  return combined.length >= 2 ? combined : `fighter_${suffix}`;
}

export async function ensureUserProfile(user: User): Promise<{
  profile: PublicProfile;
  privatePrefs: PrivateUserPrefs;
}> {
  const uid = user.uid;
  const pubRef = doc(db, 'public_profiles', uid);
  const privRef = doc(db, 'private_users', uid);

  let profile: PublicProfile;
  try {
    const snap = await getDoc(pubRef);
    if (snap.exists()) {
      profile = snap.data() as PublicProfile;
    } else {
      const displayName = (user.displayName || 'Arena Fighter').trim().slice(0, 60);
      const handle = sanitizeHandle(displayName, uid);
      const { league, rankTitle } = computeLeague(0);
      const newProfile: PublicProfile = {
        uid,
        displayName,
        handle,
        ...(user.photoURL ? { photoUrl: user.photoURL.slice(0, 512) } : {}),
        xp: 0,
        level: 1,
        rankTitle,
        league,
        wins: 0,
        losses: 0,
        streak: 0,
        bestStreak: 0,
        preferredLanguage: 'hinglish',
        roastIntensity: 'spicy',
        unlockedCharacters: getUnlockedIdsForXp(0),
        earnedBadges: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(pubRef, newProfile);
      profile = newProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `public_profiles/${uid}`);
  }

  let privatePrefs: PrivateUserPrefs;
  try {
    const privSnap = await getDoc(privRef);
    if (privSnap.exists()) {
      privatePrefs = privSnap.data() as PrivateUserPrefs;
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const newPriv: PrivateUserPrefs = {
        uid,
        email: (user.email || '').slice(0, 200),
        soundEnabled: true,
        autoSpeak: true,
        blockedUserIds: [],
        dailyChallengeDate: today,
        dailyBattlesCount: 0,
        updatedAt: serverTimestamp(),
      };
      await setDoc(privRef, newPriv);
      privatePrefs = newPriv;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `private_users/${uid}`);
  }

  return { profile, privatePrefs };
}

export async function updateProfilePreferences(
  uid: string,
  updates: {
    displayName?: string;
    handle?: string;
    preferredLanguage?: SupportedLanguageCode;
    roastIntensity?: RoastIntensity;
  }
): Promise<void> {
  const ref = doc(db, 'public_profiles', uid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) payload.displayName = updates.displayName.trim().slice(0, 60);
  if (updates.handle !== undefined) payload.handle = sanitizeId(updates.handle.toLowerCase(), 'fighter').slice(0, 32);
  if (updates.preferredLanguage !== undefined) payload.preferredLanguage = updates.preferredLanguage;
  if (updates.roastIntensity !== undefined) payload.roastIntensity = updates.roastIntensity;
  try {
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `public_profiles/${uid}`);
  }
}

export async function updatePrivatePreferences(
  uid: string,
  updates: {
    soundEnabled?: boolean;
    autoSpeak?: boolean;
    blockedUserIds?: string[];
  }
): Promise<void> {
  const ref = doc(db, 'private_users', uid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.soundEnabled !== undefined) payload.soundEnabled = updates.soundEnabled;
  if (updates.autoSpeak !== undefined) payload.autoSpeak = updates.autoSpeak;
  if (updates.blockedUserIds !== undefined) payload.blockedUserIds = updates.blockedUserIds.slice(0, 50);
  try {
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `private_users/${uid}`);
  }
}

export async function recordCompletedBattle(params: {
  uid: string;
  currentProfile: PublicProfile;
  currentPrivate: PrivateUserPrefs;
  mode: BattleMode;
  opponentId: string;
  opponentName: string;
  opponentType: 'ai' | 'human';
  language: SupportedLanguageCode;
  intensity: RoastIntensity;
  topic?: string;
  verdict: BattleVerdict;
  messages: BattleMessageItem[];
}): Promise<{ savedBattle: SavedBattle; updatedProfile: PublicProfile; newDailyCount: number }> {
  const battleId = `btl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const battleRef = doc(db, 'battles', battleId);
  const xpEarned = Math.max(0, Math.min(500, Math.round(params.verdict.xpEarned)));

  const savedBattle: SavedBattle = {
    id: battleId,
    ownerId: params.uid,
    mode: params.mode,
    opponentId: sanitizeId(params.opponentId, 'opponent'),
    opponentName: params.opponentName.slice(0, 64),
    opponentType: params.opponentType,
    language: params.language,
    intensity: params.intensity,
    ...(params.topic ? { topic: params.topic.slice(0, 200) } : {}),
    winner: params.verdict.winner,
    playerScore: params.verdict.playerScore,
    opponentScore: params.verdict.opponentScore,
    xpEarned,
    bestComeback: params.verdict.bestComeback.slice(0, 400),
    funniestMoment: params.verdict.funniestMoment.slice(0, 400),
    summary: params.verdict.summary.slice(0, 600),
    creativity: params.verdict.breakdown.creativity,
    humour: params.verdict.breakdown.humour,
    originality: params.verdict.breakdown.originality,
    timing: params.verdict.breakdown.timing,
    delivery: params.verdict.breakdown.delivery,
    status: 'completed',
    createdAt: serverTimestamp(),
  };

  const nextXp = params.currentProfile.xp + xpEarned;
  const nextLevel = computeLevelFromXp(nextXp);
  const { league, rankTitle } = computeLeague(nextXp);
  const isWin = params.verdict.winner === 'player';
  const isLoss = params.verdict.winner === 'opponent';
  const nextWins = params.currentProfile.wins + (isWin ? 1 : 0);
  const nextLosses = params.currentProfile.losses + (isLoss ? 1 : 0);
  const nextStreak = isWin ? params.currentProfile.streak + 1 : isLoss ? 0 : params.currentProfile.streak;
  const nextBestStreak = Math.max(params.currentProfile.bestStreak, nextStreak);
  const unlockedCharacters = getUnlockedIdsForXp(nextXp).slice(0, 12);

  const badgeSet = new Set(params.currentProfile.earnedBadges || []);
  badgeSet.add('first_blood');
  if (isWin) badgeSet.add('roast_victor');
  if (nextStreak >= 3) badgeSet.add('streak_3');
  if (params.language !== 'english') badgeSet.add('polyglot');
  if (params.mode === 'voice_battle') badgeSet.add('voice_gladiator');
  if (params.mode === 'debate_wars' && isWin) badgeSet.add('debate_shark');
  const earnedBadges = Array.from(badgeSet).slice(0, 30);

  const today = new Date().toISOString().slice(0, 10);
  const newDailyCount =
    params.currentPrivate.dailyChallengeDate === today
      ? (params.currentPrivate.dailyBattlesCount || 0) + 1
      : 1;

  try {
    const batch = writeBatch(db);
    batch.set(battleRef, savedBattle);

    batch.update(doc(db, 'public_profiles', params.uid), {
      xp: nextXp,
      level: nextLevel,
      rankTitle,
      league,
      wins: nextWins,
      losses: nextLosses,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      unlockedCharacters,
      earnedBadges,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'private_users', params.uid), {
      dailyChallengeDate: today,
      dailyBattlesCount: Math.min(500, newDailyCount),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `battles/${battleId}`);
  }

  // Save transcript subcollection messages (up to 16 turns for quota efficiency)
  try {
    const msgBatch = writeBatch(db);
    const trimmed = params.messages.slice(-16);
    trimmed.forEach((m, idx) => {
      const msgRef = doc(db, 'battles', battleId, 'messages', `m_${idx}_${Date.now()}`);
      msgBatch.set(msgRef, {
        ownerId: params.uid,
        sender: m.sender,
        senderName: m.senderName.slice(0, 64),
        text: m.text.slice(0, 1200),
        language: (m.language || params.language).slice(0, 32),
        createdAt: serverTimestamp(),
      });
    });
    await msgBatch.commit();
  } catch (err) {
    console.warn('Transcript subcollection save skipped:', err);
  }

  return {
    savedBattle,
    newDailyCount,
    updatedProfile: {
      ...params.currentProfile,
      xp: nextXp,
      level: nextLevel,
      rankTitle,
      league,
      wins: nextWins,
      losses: nextLosses,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      unlockedCharacters,
      earnedBadges,
    },
  };
}

export async function fetchMyBattles(uid: string): Promise<SavedBattle[]> {
  try {
    const q = query(
      collection(db, 'battles'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SavedBattle);
  } catch (err) {
    // Fallback without orderBy if composite index isn't built yet
    try {
      const q = query(collection(db, 'battles'), where('ownerId', '==', uid), limit(25));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as SavedBattle);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'battles');
    }
  }
}

export async function fetchLeaderboard(): Promise<PublicProfile[]> {
  try {
    const q = query(collection(db, 'public_profiles'), orderBy('xp', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (err) {
    try {
      const q = query(collection(db, 'public_profiles'), where('xp', '>=', 0), limit(40));
      const snap = await getDocs(q);
      return (snap.docs.map((d) => d.data() as PublicProfile)).sort((a, b) => b.xp - a.xp);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'public_profiles');
    }
  }
}

export async function fetchFriendships(uid: string): Promise<FriendshipRecord[]> {
  try {
    const q1 = query(collection(db, 'friendships'), where('requesterId', '==', uid), limit(25));
    const q2 = query(collection(db, 'friendships'), where('recipientId', '==', uid), limit(25));
    const [s1, s2] = await Promise.all([getDocs(q1), getDocs(q2)]);
    const map = new Map<string, FriendshipRecord>();
    s1.docs.forEach((d) => map.set(d.id, d.data() as FriendshipRecord));
    s2.docs.forEach((d) => map.set(d.id, d.data() as FriendshipRecord));
    return Array.from(map.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friendships');
  }
}

export async function sendFriendRequest(
  requester: PublicProfile,
  targetHandle: string
): Promise<FriendshipRecord> {
  const cleanHandle = targetHandle.trim().toLowerCase().replace(/^@/, '');
  const q = query(
    collection(db, 'public_profiles'),
    where('handle', '==', cleanHandle),
    limit(5)
  );
  const found = await getDocs(q);
  if (found.empty) {
    throw new Error(`No player found with handle @${cleanHandle}`);
  }
  const recipient = found.docs[0].data() as PublicProfile;
  if (recipient.uid === requester.uid) {
    throw new Error('You cannot add yourself as a friend.');
  }

  const pair = [requester.uid, recipient.uid].sort();
  const id = sanitizeId(`fr_${pair[0].slice(0, 12)}_${pair[1].slice(0, 12)}`);
  const rec: FriendshipRecord = {
    id,
    requesterId: requester.uid,
    recipientId: recipient.uid,
    requesterName: requester.displayName.slice(0, 64),
    recipientName: recipient.displayName.slice(0, 64),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'friendships', id), rec);
    return rec;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friendships/${id}`);
  }
}

export async function respondFriendRequest(
  friendshipId: string,
  status: 'accepted' | 'blocked'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}

export async function submitModerationReport(params: {
  reporterId: string;
  targetType: 'user' | 'battle' | 'ai_response';
  targetId: string;
  reason: string;
  details: string;
}): Promise<void> {
  const id = `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      reporterId: params.reporterId,
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      reason: params.reason.slice(0, 120),
      details: params.details.slice(0, 800),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

export async function fetchMyTournamentEntries(uid: string): Promise<string[]> {
  try {
    const q = query(collection(db, 'tournament_entries'), where('userId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().tournamentId || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tournament_entries');
  }
}

export async function joinTournament(profile: PublicProfile, tournamentId: string): Promise<void> {
  const id = sanitizeId(`te_${tournamentId}_${profile.uid.slice(0, 16)}`);
  try {
    await setDoc(doc(db, 'tournament_entries', id), {
      id,
      userId: profile.uid,
      tournamentId: sanitizeId(tournamentId),
      displayName: profile.displayName.slice(0, 64),
      preferredLanguage: profile.preferredLanguage,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tournament_entries/${id}`);
  }
}
