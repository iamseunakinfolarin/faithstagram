# Faithstagram product plan

Agreed with Seun, December 2026. This is the source of truth for the next phases
(web accounts and posting, paid plans, then the iOS app).

## Purpose

A clean feed where people receive edifying content from ministries, and where
ordinary believers share what builds others up: what they learned in church, a
sermon point, a testimony, an act of kindness. Every part of the product should
keep that purpose in front of people.

## Accounts

| Account | Who | Can do |
|---|---|---|
| Personal (free) | Anyone aged 13+ | Follow, react, save; post text and photos in the categories below |
| Ministry (free) | Churches and ministries | Managed in Studio; posts text, photos, Scripture cards |
| Paid (ministry or personal) | Supporters | Everything above, plus video uploads and eligibility for the verified badge |
| Community channels | Run by Faithstagram | Fed by personal posts in a category; the team features the best |

### Ministry states

1. **Unclaimed**: created by Faithstagram from public content. Shows a small grey "Unclaimed" tag and a "Is this your ministry? Claim it" button. The ministry can also ask for its content to be removed.
2. **Claimed**: ownership proven (email at the ministry's own domain, a code posted on its official site or social account, or a manual check by the team). Tag removed; Studio access granted. Ministries that sign up directly start here.
3. **Verified**: gold badge. Requires an active paid plan and a review by the team. The badge is earned by review, not bought.

### Paid plans

- **Ministry**: $100 plus an optional donation. Sold on the web in Studio (Stripe). Billing period to confirm.
- **Personal**: unlocks video uploads. Price and period to confirm.
- Apple rule: anything bought inside the iOS app must use In-App Purchase (15 to 30% fee). The iOS app therefore sells nothing for ministries; personal plans are either web-only (with the US link-out to web checkout) or also offered through In-App Purchase. To decide when the iOS build starts.

## Categories for personal posts

Every personal post starts by choosing a category. The composer shows the
category's verse and a short prompt. There is no blank "post anything" box.

| Category | Verse (KJV) | Channel |
|---|---|---|
| What I learned | "A wise man will hear, and will increase learning" (Proverbs 1:5) | |
| Sermon notes | "Faith cometh by hearing, and hearing by the word of God" (Romans 10:17) | Sermon Notes |
| Act of kindness | "Be ye kind one to another" (Ephesians 4:32) | Deliberately Kind |
| Testimony | "They overcame him by the blood of the Lamb, and by the word of their testimony" (Revelation 12:11) | Testimonies |
| Scripture | "Thy word is a lamp unto my feet, and a light unto my path" (Psalm 119:105) | |
| Prayer | "Pray one for another, that ye may be healed" (James 5:16) | Prayer |
| Encouragement | "Comfort yourselves together, and edify one another" (1 Thessalonians 5:11) | |
| Personal evangelism | "Go ye into all the world, and preach the gospel to every creature" (Mark 16:15) | |

## Reactions

Amen, Inspired, Encouraged, Praying. No public counts. No comments at launch.

## Moderation

- All Christian traditions are welcome. The AI judges tone and safety, never doctrine.
- **While writing**: gentle AI hints in the composer ("This might read as harsh. Want to rephrase?").
- **On posting**: the text and photo are checked. Three outcomes:
  1. **Clear**: reaches followers and can be picked up in Discover and community channels.
  2. **Held in moderation**: not aligned with the platform's purpose (off-topic, promotion, a rant). Stays visible on the author's own profile with a kind note explaining why, and can be edited. Does not reach feeds.
  3. **Harmful**: abuse, sexual content, hate, scams or threats to safety. Hidden at once and sent for review.
- **Review queue** in Studio. Flagged items and user reports are handled within 24 hours.
- **Trust levels**: new accounts reach fewer people at first; a good record widens reach; repeat problems narrow it.
- Report and block on every post and profile.

## Feed

- **Following**: ministries and people you follow.
- **Discover**: ministries, featured community posts, and cleared personal posts from trusted accounts.
- Ministry content leads; personal posts are woven in.

## Safety for under-18s

- No direct messages for anyone at launch.
- Prayer posts from under-18s default to followers only.

## Build order

1. **Web: accounts and claiming.** Personal sign-up with a 13+ age check, ministry sign-up, the claim flow, the "Unclaimed" tag.
2. **Web: personal posting.** The eight categories with verses, photo upload, AI checks while writing and on posting, Studio review queue, reactions, report and block.
3. **Web: paid plans.** Stripe checkout, badge review, video unlocked for paid accounts.
4. **iOS app v1 (Expo, React Native).** Feed, Reels, Stories, profiles, composer with categories and AI hints, reactions, notifications, report and block, in-app account deletion, Sign in with Apple. Same Supabase database and Mux video as the web app.

Steps 1 and 2 must land before the iOS app is submitted: Apple requires filtering, report, block and account deletion for apps where users post.
