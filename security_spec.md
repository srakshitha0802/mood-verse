# Moodverse Firestore Security Specification

## 1. Data Invariants
1. Every document across `/users/{userId}` and all subcollections (`dailyUpdates`, `moodEntries`, `journalEntries`, `cbtReframes`, `appointments`, `voiceSessions`) belongs strictly to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. No subcollection record may be created unless the parent `/users/{userId}` profile document exists (Master Gate relational sync).
3. All document IDs (`userId`, `dateId`, `entryId`, `reframeId`, `appointmentId`, `sessionId`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and `dailyUpdates/{dateId}` must match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` and match `data.dateKey`.
4. Every string field enforces explicit `.size()` bounds synchronized verbatim with `firebase-blueprint.json`.
5. Every bounded array (`habits`) enforces `.size() <= 10` and validates element type (`size() == 0 || habits[0] is string`).
6. All `createdAt` timestamps must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
7. Every `allow list` rule enforces `resource.data.userId == request.auth.uid` without calling `get()` or `exists()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)
1. **Cross-user profile read**: User B attempts `get /users/{userA}` -> DENIED (PII isolation).
2. **Unverified email write**: Authenticated token with `email_verified: false` writes `/users/{uid}` -> DENIED.
3. **Ghost/Shadow field injection**: Create `/users/{uid}` with extra field `isAdmin: true` -> DENIED (`hasOnly`).
4. **Identity spoofing**: User A creates `/users/{userA}/moodEntries/m1` with `userId: userB` -> DENIED.
5. **Orphaned subcollection write**: Create `/users/{uid}/dailyUpdates/2026-11-22` before `/users/{uid}` exists -> DENIED (Master Gate `exists`).
6. **ID poisoning (1.5KB ID)**: Create `/users/{uid}/journalEntries/{1500-char-string}` -> DENIED (`isValidId`).
7. **Timestamp forgery**: Create `/users/{uid}/moodEntries/m1` with client-supplied past timestamp `createdAt != request.time` -> DENIED.
8. **Immutable field tampering**: Update `/users/{uid}/dailyUpdates/2026-11-22` altering `createdAt` or `userId` -> DENIED.
9. **Value poisoning on update**: Update `/users/{uid}/dailyUpdates/2026-11-22` setting `energyLevel: 999` or `reflection: <5000 chars>` -> DENIED (`isValidDailyUpdate` wraps update).
10. **Unbounded array abuse**: Create `/users/{uid}/dailyUpdates/2026-11-22` with 25 items in `habits` -> DENIED (`habits.size() <= 10`).
11. **Array type poisoning**: Create `/users/{uid}/dailyUpdates/2026-11-22` with `habits: [12345]` -> DENIED (`habits[0] is string`).
12. **Blanket query scraping**: User B attempts `list /users/{userA}/journalEntries` -> DENIED (`isOwner(userId) && resource.data.userId == request.auth.uid`).
