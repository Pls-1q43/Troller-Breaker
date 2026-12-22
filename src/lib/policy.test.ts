import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BATCH_CLEAN_CHUNK_SIZE,
  BATCH_CLEAN_DELAY_MS,
  DEFAULT_DECISION_PROVIDERS,
  DEFAULT_POLICY_CONFIG,
  GEMINI_DECISION_FALLBACK_MODEL,
  GEMINI_DECISION_PRIMARY_MODEL,
  POTENTIAL_TROLL_MIN_EXCLUSIVE,
  buildAuditCsv,
  buildConsoleDiagnosticReport,
  buildNormalizedWhitelistSet,
  buildPotentialTrollList,
  buildPotentialTrollsCsv,
  chunkArray,
  clampThreshold,
  evaluateDecisionPolicy,
  isFriendlyCommentItem,
  isGeminiQuotaExhaustedError,
  isSelfAccountComment,
  isUserWhitelisted,
  normalizeDecisionProviderSettings,
  normalizeExtensionLanguage,
  parseJikeNotificationsPayload,
  parseThreadsActivityPayload,
  parseWeiboCommentPayload,
  parseXMentionsPayload,
  resolveGeminiDecisionModelChain,
  resolveProviderEndpoint,
  sanitizeDebugPayload,
  sanitizeHttpUrl,
  shouldFallbackGeminiDecisionModel,
  stripWeiboHtml,
} from './policy';
import type { WeiboCommentItem } from './types';

test('clampThreshold enforces Gemini Decision calibrated bounds (0.10..0.95) and default poll interval is 5 min', () => {
  assert.equal(clampThreshold(0.01), 0.1);
  assert.equal(clampThreshold(0.99), 0.95);
  assert.equal(clampThreshold(0.72), 0.72);
  assert.equal(clampThreshold(Number.NaN), DEFAULT_POLICY_CONFIG.unfriendlyThreshold);
  assert.equal(DEFAULT_POLICY_CONFIG.pollIntervalMinutes, 5);
});

test('evaluateDecisionPolicy deletes unfriendly comments on Weibo in auto mode', () => {
  const result = evaluateDecisionPolicy(
    { authorName: '恶意喷子', authorUid: '1001', platform: 'weibo' },
    { isUnfriendlyProb: 0.91, category: 'sarcasm_mockery', hostilityScore: 2.3 },
    DEFAULT_POLICY_CONFIG,
  );
  assert.equal(result.shouldDelete, true);
  assert.equal(result.shouldHide, false);
  assert.equal(result.shouldCollapseAndMute, false);
  assert.equal(result.enforcementAction, 'delete');
  assert.equal(result.actionStatus, 'deleted');
});

test('evaluateDecisionPolicy uses Hide reply (hidden) on X instead of delete', () => {
  const result = evaluateDecisionPolicy(
    { authorName: 'snarky_dev', authorUid: '9911', platform: 'x' },
    { isUnfriendlyProb: 0.92, category: 'rhetorical_attack', hostilityScore: 2.1 },
    DEFAULT_POLICY_CONFIG,
  );
  assert.equal(result.shouldDelete, false);
  assert.equal(result.shouldHide, true);
  assert.equal(result.shouldCollapseAndMute, false);
  assert.equal(result.enforcementAction, 'hide_reply');
  assert.equal(result.actionStatus, 'hidden');
});

test('evaluateDecisionPolicy uses Collapse & Mute (collapsed) on Jike instead of delete', () => {
  const result = evaluateDecisionPolicy(
    { authorName: '恶意即友', authorUid: 'jk_901', platform: 'jike' },
    { isUnfriendlyProb: 0.91, category: 'provocation', hostilityScore: 2.3 },
    DEFAULT_POLICY_CONFIG,
  );
  assert.equal(result.shouldDelete, false);
  assert.equal(result.shouldHide, false);
  assert.equal(result.shouldCollapseAndMute, true);
  assert.equal(result.enforcementAction, 'collapse_and_mute');
  assert.equal(result.actionStatus, 'collapsed');
});

test('evaluateDecisionPolicy uses Hide for everyone (hidden) on Threads in auto mode and flags in spare mode', () => {
  const autoRes = evaluateDecisionPolicy(
    { authorName: 'snarky_threads_user', authorUid: 'th_901', platform: 'threads' },
    { isUnfriendlyProb: 0.91, category: 'sarcasm_mockery', hostilityScore: 2.2 },
    DEFAULT_POLICY_CONFIG,
  );
  assert.equal(autoRes.shouldDelete, false);
  assert.equal(autoRes.shouldHide, true);
  assert.equal(autoRes.shouldCollapseAndMute, false);
  assert.equal(autoRes.enforcementAction, 'hide_for_everyone');
  assert.equal(autoRes.actionStatus, 'hidden');

  const spareRes = evaluateDecisionPolicy(
    { authorName: 'snarky_threads_user', authorUid: 'th_901', platform: 'threads' },
    { isUnfriendlyProb: 0.91, category: 'sarcasm_mockery', hostilityScore: 2.2 },
    {
      ...DEFAULT_POLICY_CONFIG,
      platforms: {
        ...DEFAULT_POLICY_CONFIG.platforms,
        threads: { enabled: true, mode: 'spare' },
      },
    },
  );
  assert.equal(spareRes.shouldDelete, false);
  assert.equal(spareRes.shouldHide, false);
  assert.equal(spareRes.enforcementAction, 'none');
  assert.equal(spareRes.actionStatus, 'dry_run_flagged');
});

test('evaluateDecisionPolicy supports independent per-platform modes with shared thresholds', () => {
  const mixedPolicy = {
    ...DEFAULT_POLICY_CONFIG,
    platforms: {
      weibo: { enabled: true, mode: 'auto' as const },
      x: { enabled: true, mode: 'spare' as const },
      jike: { enabled: true, mode: 'spare' as const },
      threads: { enabled: true, mode: 'auto' as const },
    },
  };

  const weiboRes = evaluateDecisionPolicy(
    { authorName: '喷子A', authorUid: '1', platform: 'weibo' },
    { isUnfriendlyProb: 0.89, category: 'provocation', hostilityScore: 2.0 },
    mixedPolicy,
  );
  const xRes = evaluateDecisionPolicy(
    { authorName: 'troll_b', authorUid: '2', platform: 'x' },
    { isUnfriendlyProb: 0.89, category: 'provocation', hostilityScore: 2.0 },
    mixedPolicy,
  );
  const jikeRes = evaluateDecisionPolicy(
    { authorName: '喷子C', authorUid: '3', platform: 'jike' },
    { isUnfriendlyProb: 0.89, category: 'provocation', hostilityScore: 2.0 },
    mixedPolicy,
  );
  const threadsRes = evaluateDecisionPolicy(
    { authorName: 'troll_d', authorUid: '4', platform: 'threads' },
    { isUnfriendlyProb: 0.89, category: 'provocation', hostilityScore: 2.0 },
    mixedPolicy,
  );

  assert.equal(weiboRes.actionStatus, 'deleted');
  assert.equal(xRes.actionStatus, 'dry_run_flagged');
  assert.equal(xRes.shouldHide, false);
  assert.equal(jikeRes.actionStatus, 'dry_run_flagged');
  assert.equal(jikeRes.shouldDelete, false);
  assert.equal(jikeRes.shouldCollapseAndMute, false);
  assert.equal(threadsRes.actionStatus, 'hidden');
  assert.equal(threadsRes.shouldHide, true);
  assert.equal(threadsRes.enforcementAction, 'hide_for_everyone');
});

test('autoWhitelistSelf automatically whitelists owner account per platform and skips enforcement', () => {
  const selfPolicy = {
    ...DEFAULT_POLICY_CONFIG,
    autoWhitelistSelf: true,
    selfAccounts: {
      weibo: { uid: '888001', name: '我的微博号' },
      x: { uid: '888002', name: 'my_x_handle' },
      jike: { uid: 'jk_me', name: '我的即刻' },
      threads: { uid: '888004', name: 'my_threads_handle' },
    },
  };

  assert.equal(
    isSelfAccountComment({ authorName: '任意改名', authorUid: '888001', platform: 'weibo' }, selfPolicy),
    true,
  );
  assert.equal(
    isSelfAccountComment({ authorName: '@my_x_handle', authorUid: '', platform: 'x' }, selfPolicy),
    true,
  );
  assert.equal(
    isSelfAccountComment({ authorName: '我的即刻', authorUid: '', platform: 'jike' }, selfPolicy),
    true,
  );
  assert.equal(
    isSelfAccountComment({ authorName: '@my_threads_handle', authorUid: '', platform: 'threads' }, selfPolicy),
    true,
  );
  assert.equal(
    isSelfAccountComment({ authorName: '陌生人', authorUid: '999', platform: 'weibo' }, selfPolicy),
    false,
  );

  const verdict = evaluateDecisionPolicy(
    { authorName: 'my_x_handle', authorUid: '888002', platform: 'x' },
    { isUnfriendlyProb: 0.99, category: 'insult_abuse', hostilityScore: 3.0 },
    selfPolicy,
  );
  assert.equal(verdict.actionStatus, 'whitelisted');
  assert.equal(verdict.shouldHide, false);

  // Turning off autoWhitelistSelf stops auto-skipping
  assert.equal(
    isSelfAccountComment(
      { authorName: 'my_x_handle', authorUid: '888002', platform: 'x' },
      { ...selfPolicy, autoWhitelistSelf: false },
    ),
    false,
  );
});

test('evaluateDecisionPolicy skips manually whitelisted users by nickname, handle, or UID', () => {
  assert.equal(
    isUserWhitelisted({ authorName: '@alex_dev', authorUid: '999' }, ['alex_dev']),
    true,
  );
  const result = evaluateDecisionPolicy(
    { authorName: '好友小王', authorUid: '3104982210', platform: 'weibo' },
    { isUnfriendlyProb: 0.95, category: 'insult_abuse', hostilityScore: 2.9 },
    { ...DEFAULT_POLICY_CONFIG, whitelistUsers: ['3104982210'] },
  );
  assert.equal(result.shouldDelete, false);
  assert.equal(result.actionStatus, 'whitelisted');
});

test('evaluateDecisionPolicy keeps friendly comments below threshold', () => {
  const result = evaluateDecisionPolicy(
    { authorName: '普通网友', authorUid: '2002', platform: 'weibo' },
    { isUnfriendlyProb: 0.12, category: 'friendly', hostilityScore: 0.1 },
    DEFAULT_POLICY_CONFIG,
  );
  assert.equal(result.shouldDelete, false);
  assert.equal(result.shouldHide, false);
  assert.equal(result.actionStatus, 'kept');
});

test('stripWeiboHtml extracts emoji alt text and removes markup', () => {
  const raw = '写得太好了<img alt="[赞]" src="x.png"/> <a href="/u/1">@博主</a><br/>继续加油&nbsp;!';
  assert.equal(stripWeiboHtml(raw), '写得太好了[赞] @博主 继续加油 !');
});

test('parseWeiboCommentPayload deduplicates seen IDs and filters old comments outside window', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  const payload = {
    data: {
      comments: [
        {
          idstr: '101',
          text_raw: '已经扫描过的评论',
          created_at: '2026-12-14T11:30:00Z',
          user: { idstr: 'u1', screen_name: '用户A' },
        },
        {
          idstr: '102',
          text_raw: '三天前的旧评论',
          created_at: '2026-12-10T11:30:00Z',
          user: { idstr: 'u2', screen_name: '用户B' },
        },
        {
          idstr: '103',
          text: '刚收到的新评论<img alt="[怒]" src="e.png">',
          created_at: '2026-12-14T11:55:00Z',
          user: { idstr: 'u3', screen_name: '用户C' },
          status: {
            idstr: '5100999',
            mblogid: 'P1aBcD',
            user: { idstr: '778899' },
            text_raw: '原微博正文测试',
          },
        },
      ],
    },
  };
  const parsed = parseWeiboCommentPayload(payload, new Set(['101']), now, 24);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, '103');
  assert.equal(parsed[0].platform, 'weibo');
  assert.equal(parsed[0].text, '刚收到的新评论[怒]');
  assert.equal(parsed[0].postUrl, 'https://weibo.com/778899/P1aBcD');
});

test('parseXMentionsPayload keeps only other users replies and skips own tweets', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  const parsed = parseXMentionsPayload(
    {
      globalObjects: {
        users: {
          '10': { id_str: '10', screen_name: 'me_owner' },
          '20': { id_str: '20', screen_name: 'critic_user' },
        },
        tweets: {
          '900': {
            id_str: '900',
            full_text: 'My original post',
            created_at: '2026-12-14T10:00:00Z',
            user_id_str: '10',
          },
          '901': {
            id_str: '901',
            full_text: 'Self follow-up reply',
            created_at: '2026-12-14T11:00:00Z',
            user_id_str: '10',
            in_reply_to_status_id_str: '900',
          },
          '902': {
            id_str: '902',
            full_text: 'Terrible take, delete this.',
            created_at: '2026-12-14T11:50:00Z',
            user_id_str: '20',
            in_reply_to_status_id_str: '900',
          },
        },
      },
    },
    new Set(),
    now,
    24,
    '10',
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, '902');
  assert.equal(parsed[0].platform, 'x');
  assert.equal(parsed[0].authorName, 'critic_user');
  assert.equal(parsed[0].postExcerpt, 'My original post');
  assert.equal(parsed[0].postUrl, 'https://x.com/me_owner/status/900');
  assert.equal(parsed[0].commentUrl, 'https://x.com/critic_user/status/902');
});

test('parseJikeNotificationsPayload extracts only COMMENT/REPLY notifications', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  const parsed = parseJikeNotificationsPayload(
    {
      data: [
        {
          id: 'n1',
          type: 'LIKE_PERSONAL_UPDATE',
          createdAt: '2026-12-14T11:50:00Z',
          actionItem: { id: 'l1', content: '点赞了你' },
        },
        {
          id: 'n2',
          type: 'COMMENT_PERSONAL_UPDATE',
          createdAt: '2026-12-14T11:55:00Z',
          actionItem: {
            id: 'c_jike_1',
            content: '写得太差了吧？',
            targetId: 'post_9988',
            targetType: 'ORIGINAL_POST',
            users: [{ username: 'jk_u1', screenName: '即友挑刺君' }],
          },
          referenceItem: { id: 'post_9988', content: '我的即刻动态正文', type: 'ORIGINAL_POST' },
        },
      ],
    },
    new Set(),
    now,
    24,
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'c_jike_1');
  assert.equal(parsed[0].notificationId, 'n2');
  assert.equal(parsed[0].targetId, 'post_9988');
  assert.equal(parsed[0].platform, 'jike');
  assert.equal(parsed[0].authorName, '即友挑刺君');
  assert.equal(parsed[0].targetType, 'ORIGINAL_POST');
  assert.equal(parsed[0].postUrl, 'https://web.okjike.com/originalPost/post_9988');
});

test('parseThreadsActivityPayload extracts received replies, skips likes/self/seen/old, and builds threads.com URLs', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  const parsed = parseThreadsActivityPayload(
    {
      new_stories: [
        {
          notif_name: 'text_post_app_like',
          args: {
            media_id: 'th_like_1',
            profile_id: '201',
            profile_name: 'liker',
            timestamp: Math.floor((now - 60_000) / 1000),
          },
        },
        {
          notif_name: 'text_post_app_reply',
          args: {
            media_id: 'th_self_1',
            profile_id: '999',
            profile_name: 'owner_me',
            reply_text: 'Self follow-up on Threads',
            timestamp: Math.floor((now - 60_000) / 1000),
          },
        },
        {
          notif_name: 'text_post_app_reply',
          args: {
            media_id: 'th_seen_1',
            profile_id: '202',
            profile_name: 'seen_user',
            reply_text: 'Already scanned reply',
            timestamp: Math.floor((now - 60_000) / 1000),
          },
        },
        {
          notif_name: 'text_post_app_reply',
          args: {
            media_id: 'th_old_1',
            profile_id: '203',
            profile_name: 'old_user',
            reply_text: 'Three days old reply',
            timestamp: Math.floor((now - 72 * 3600 * 1000) / 1000),
          },
        },
        {
          notif_name: 'text_post_app_reply',
          args: {
            media_id: 'th_reply_42',
            media_code: 'C9ReplyCode',
            containing_thread_id: 'th_root_10',
            parent_code: 'C9RootCode',
            parent_username: 'owner_me',
            parent_text: 'My Threads launch post',
            profile_id: '305',
            profile_name: 'snarky_replyer',
            reply_text: '就这水准也好意思发出来？',
            timestamp: Math.floor((now - 300_000) / 1000),
          },
        },
      ],
    },
    new Set(['th_seen_1']),
    now,
    24,
    '999',
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'th_reply_42');
  assert.equal(parsed[0].platform, 'threads');
  assert.equal(parsed[0].authorName, 'snarky_replyer');
  assert.equal(parsed[0].authorUid, '305');
  assert.equal(parsed[0].targetId, 'th_root_10');
  assert.equal(parsed[0].postExcerpt, 'My Threads launch post');
  assert.equal(parsed[0].postUrl, 'https://www.threads.com/@owner_me/post/C9RootCode');
  assert.equal(parsed[0].commentUrl, 'https://www.threads.com/@snarky_replyer/post/C9ReplyCode');
});

test('buildAuditCsv includes platform column and escapes commas and quotes cleanly', () => {
  const csv = buildAuditCsv([
    {
      id: '9001',
      platform: 'x',
      authorName: '测试"用户"',
      authorUid: '123',
      text: '你好, 世界',
      postExcerpt: '原帖',
      createdAt: '2026-12-14T12:00:00Z',
      sourceLabel: 'X Replies',
      status: 'hidden',
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('平台,'));
  assert.ok(lines[1].startsWith('X,'));
  assert.ok(lines[1].includes('"测试""用户"""'));
  assert.ok(lines[1].includes('"你好, 世界"'));
});

test('buildPotentialTrollList collects authors with strictly > 3 malicious comments and excludes whitelist & self', () => {
  const makeComment = (
    id: string,
    platform: 'weibo' | 'x' | 'jike',
    authorUid: string,
    authorName: string,
    status: WeiboCommentItem['status'],
    iso: string,
  ): WeiboCommentItem => ({
    id,
    platform,
    authorName,
    authorUid,
    text: `comment ${id}`,
    postExcerpt: 'post',
    createdAt: iso,
    sourceLabel: platform,
    status,
    decision: {
      isUnfriendlyProb: 0.91,
      noulConfidence: 0.89,
      category: 'sarcasm_mockery',
      categoryConfidence: 0.85,
      categoryProbabilities: {
        friendly: 0.05,
        sarcasm_mockery: 0.85,
        insult_abuse: 0.04,
        rhetorical_attack: 0.04,
        provocation: 0.02,
      },
      hostilityScore: 2.2,
      hostilityConfidence: 0.84,
      hostilityProbabilities: { '0': 0.02, '1': 0.1, '2': 0.56, '3': 0.32 },
      hostilityLegend: {},
      latencyMs: 120,
      outputTokens: 0,
      model: 'gemini-decision-2',
      evaluatedAt: iso,
    },
  });

  const policy = {
    ...DEFAULT_POLICY_CONFIG,
    autoWhitelistSelf: true,
    whitelistUsers: ['white_uid'],
    selfAccounts: {
      weibo: { uid: 'owner_uid', name: '博主本人' },
      x: { uid: '', name: '' },
      jike: { uid: '', name: '' },
      threads: { uid: '', name: '' },
    },
  };

  const comments: WeiboCommentItem[] = [
    // Author with 4 malicious comments (> 3) -> INCLUDED
    makeComment('c1', 'weibo', 'troll_1', '高频喷子', 'deleted', '2026-12-14T10:00:00Z'),
    makeComment('c2', 'weibo', 'troll_1', '高频喷子', 'dry_run_flagged', '2026-12-14T11:00:00Z'),
    makeComment('c3', 'weibo', 'troll_1', '高频喷子', 'deleted', '2026-12-14T12:00:00Z'),
    makeComment('c4', 'weibo', 'troll_1', '高频喷子', 'dry_run_flagged', '2026-12-14T13:00:00Z'),
    // Duplicate id should not inflate count
    makeComment('c4', 'weibo', 'troll_1', '高频喷子', 'dry_run_flagged', '2026-12-14T13:00:00Z'),
    // Jike author with 4 collapsed/flagged comments (> 3) -> INCLUDED
    makeComment('j1', 'jike', 'jk_troll', '即刻老喷子', 'collapsed', '2026-12-14T10:00:00Z'),
    makeComment('j2', 'jike', 'jk_troll', '即刻老喷子', 'collapsed', '2026-12-14T11:00:00Z'),
    makeComment('j3', 'jike', 'jk_troll', '即刻老喷子', 'collapsed', '2026-12-14T12:00:00Z'),
    makeComment('j4', 'jike', 'jk_troll', '即刻老喷子', 'dry_run_flagged', '2026-12-14T13:05:00Z'),
    // Author with exactly 3 malicious comments (not > 3) -> EXCLUDED
    makeComment('b1', 'x', 'border_3', 'border_user', 'hidden', '2026-12-14T10:00:00Z'),
    makeComment('b2', 'x', 'border_3', 'border_user', 'hidden', '2026-12-14T11:00:00Z'),
    makeComment('b3', 'x', 'border_3', 'border_user', 'dry_run_flagged', '2026-12-14T12:00:00Z'),
    makeComment('b4', 'x', 'border_3', 'border_user', 'kept', '2026-12-14T13:00:00Z'),
    // Whitelisted author with 4 malicious -> EXCLUDED
    makeComment('w1', 'weibo', 'white_uid', '好友白名单', 'deleted', '2026-12-14T10:00:00Z'),
    makeComment('w2', 'weibo', 'white_uid', '好友白名单', 'deleted', '2026-12-14T11:00:00Z'),
    makeComment('w3', 'weibo', 'white_uid', '好友白名单', 'deleted', '2026-12-14T12:00:00Z'),
    makeComment('w4', 'weibo', 'white_uid', '好友白名单', 'deleted', '2026-12-14T13:00:00Z'),
    // Owner self account with 4 malicious -> EXCLUDED
    makeComment('s1', 'weibo', 'owner_uid', '博主本人', 'deleted', '2026-12-14T10:00:00Z'),
    makeComment('s2', 'weibo', 'owner_uid', '博主本人', 'deleted', '2026-12-14T11:00:00Z'),
    makeComment('s3', 'weibo', 'owner_uid', '博主本人', 'deleted', '2026-12-14T12:00:00Z'),
    makeComment('s4', 'weibo', 'owner_uid', '博主本人', 'deleted', '2026-12-14T13:00:00Z'),
  ];

  assert.equal(POTENTIAL_TROLL_MIN_EXCLUSIVE, 3);
  const trolls = buildPotentialTrollList(comments, policy);
  assert.equal(trolls.length, 2);
  const jikeTroll = trolls.find((t) => t.platform === 'jike')!;
  const weiboTroll = trolls.find((t) => t.platform === 'weibo')!;
  assert.equal(weiboTroll.authorUid, 'troll_1');
  assert.equal(weiboTroll.hitCount, 4);
  assert.equal(weiboTroll.deletedCount, 2);
  assert.equal(weiboTroll.flaggedCount, 2);
  assert.equal(jikeTroll.authorUid, 'jk_troll');
  assert.equal(jikeTroll.hitCount, 4);
  assert.equal(jikeTroll.collapsedCount, 3);
  assert.equal(jikeTroll.flaggedCount, 1);

  const csv = buildPotentialTrollsCsv(trolls);
  assert.ok(csv.includes('高频喷子'));
  assert.ok(csv.includes('即刻老喷子'));
  assert.ok(csv.includes('即刻折叠免打扰次数'));
  assert.ok(csv.includes('标记次数'));
});

test('resolveProviderEndpoint handles official defaults, custom relays, and explicit endpoints', () => {
  assert.equal(
    resolveProviderEndpoint('gemini', DEFAULT_DECISION_PROVIDERS.providers.gemini.baseUrl),
    'https://generativelanguage.googleapis.com/v1beta/decisions',
  );
  assert.equal(
    resolveProviderEndpoint('openai', DEFAULT_DECISION_PROVIDERS.providers.openai.baseUrl),
    'https://api.openai.com/v1/decisions',
  );
  assert.equal(
    resolveProviderEndpoint('jev', DEFAULT_DECISION_PROVIDERS.providers.jev.baseUrl),
    'https://api.typesafe.ai/v1/systemone',
  );
  // Trailing slashes & custom relays
  assert.equal(
    resolveProviderEndpoint('openai', 'https://relay.example.com/v1///'),
    'https://relay.example.com/v1/decisions',
  );
  assert.equal(
    resolveProviderEndpoint('gemini', 'http://127.0.0.1:8787/proxy/v1beta/'),
    'http://127.0.0.1:8787/proxy/v1beta/decisions',
  );
  // Explicit endpoint paths preserved as-is
  assert.equal(
    resolveProviderEndpoint('jev', 'https://openrouter.ai/api/v1/systemone'),
    'https://openrouter.ai/api/v1/systemone',
  );
});

test('normalizeDecisionProviderSettings and normalizeExtensionLanguage sanitize inputs safely', () => {
  const normalized = normalizeDecisionProviderSettings({
    activeProvider: 'openai',
    providers: {
      gemini: DEFAULT_DECISION_PROVIDERS.providers.gemini,
      openai: {
        baseUrl: 'https://my-proxy.dev/v1/',
        model: 'gpt-6-luna',
      },
      jev: DEFAULT_DECISION_PROVIDERS.providers.jev,
    },
  });
  assert.equal(normalized.activeProvider, 'openai');
  assert.equal(normalized.providers.openai.baseUrl, 'https://my-proxy.dev/v1');
  assert.equal(normalized.providers.gemini.baseUrl, DEFAULT_DECISION_PROVIDERS.providers.gemini.baseUrl);
  assert.equal(normalized.providers.jev.model, DEFAULT_DECISION_PROVIDERS.providers.jev.model);

  assert.equal(normalizeExtensionLanguage('en'), 'en');
  assert.equal(normalizeExtensionLanguage('zh'), 'zh');
  assert.equal(normalizeExtensionLanguage('zh-TW'), 'zh-TW');
  assert.equal(normalizeExtensionLanguage('zh_TW'), 'zh-TW');
  assert.equal(normalizeExtensionLanguage('zh-HK'), 'zh-TW');
  assert.equal(normalizeExtensionLanguage('zh-MO'), 'zh-TW');
  assert.equal(normalizeExtensionLanguage('zh-Hant'), 'zh-TW');
  assert.equal(normalizeExtensionLanguage('zh-CN'), 'zh');
  assert.equal(normalizeExtensionLanguage('vi'), 'vi');
  assert.equal(normalizeExtensionLanguage('vi-VN'), 'vi');
  assert.equal(normalizeExtensionLanguage('ja'), 'ja');
  assert.equal(normalizeExtensionLanguage('ja-JP'), 'ja');
  assert.equal(normalizeExtensionLanguage('ko'), 'ko');
  assert.equal(normalizeExtensionLanguage('ko-KR'), 'ko');
  assert.equal(normalizeExtensionLanguage('unknown'), 'auto');
});

test('sanitizeHttpUrl, isFriendlyCommentItem, and chunkArray enforce link safety and chunked batch limits', () => {
  assert.equal(sanitizeHttpUrl('https://weibo.com/123/AbC'), 'https://weibo.com/123/AbC');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeHttpUrl('jike://page.jk/post/1'), undefined);
  assert.equal(sanitizeHttpUrl(''), undefined);

  assert.equal(isFriendlyCommentItem({ status: 'kept' }), true);
  assert.equal(isFriendlyCommentItem({ status: 'whitelisted' }), true);
  assert.equal(isFriendlyCommentItem({ status: 'restored' }), true);
  assert.equal(isFriendlyCommentItem({ status: 'pending' }), false);
  assert.equal(isFriendlyCommentItem({ status: 'dry_run_flagged' }), false);
  assert.equal(
    isFriendlyCommentItem(
      {
        status: 'pending',
        decision: {
          isUnfriendlyProb: 0.12,
          noulConfidence: 0.9,
          category: 'friendly',
          categoryConfidence: 0.9,
          categoryProbabilities: { friendly: 0.9 },
          hostilityScore: 0.1,
          hostilityConfidence: 0.9,
          hostilityLegend: {},
          hostilityProbabilities: { '0': 0.95 },
          model: 'gemini-decision-2',
          latencyMs: 100,
          outputTokens: 0,
          evaluatedAt: '2026-12-15T00:00:00Z',
        },
      },
      0.72,
    ),
    true,
  );
  assert.equal(
    isFriendlyCommentItem(
      {
        status: 'pending',
        decision: {
          isUnfriendlyProb: 0.88,
          noulConfidence: 0.9,
          category: 'sarcasm_mockery',
          categoryConfidence: 0.85,
          categoryProbabilities: { sarcasm_mockery: 0.85 },
          hostilityScore: 2.1,
          hostilityConfidence: 0.9,
          hostilityLegend: {},
          hostilityProbabilities: { '2': 0.8 },
          model: 'gemini-decision-2',
          latencyMs: 100,
          outputTokens: 0,
          evaluatedAt: '2026-12-15T00:00:00Z',
        },
      },
      0.72,
    ),
    false,
  );

  assert.equal(BATCH_CLEAN_CHUNK_SIZE, 10);
  assert.ok(BATCH_CLEAN_DELAY_MS >= 2000);
  const chunks = chunkArray(Array.from({ length: 25 }, (_, i) => i), BATCH_CLEAN_CHUNK_SIZE);
  assert.deepEqual(
    chunks.map((c) => c.length),
    [10, 10, 5],
  );
  assert.deepEqual(chunkArray([], 10), []);
});

test('sanitizeDebugPayload and buildConsoleDiagnosticReport redact all secrets, tokens, and cookies', () => {
  const fakeGoogKey = 'AI' + 'zaSyDemoSecretKey1234567890';
  const fakeOpenAiKey = 'sk-' + 'liveSecretToken9876543210';
  const sanitized = sanitizeDebugPayload({
    apiKey: fakeGoogKey,
    authorization: `Bearer ${fakeOpenAiKey}`,
    cookie: 'SUB=abc; ct0=xyz',
    ct0: 'csrf-token-value',
    sub: 'weibo-sub-value',
    note: `Failed with key ${fakeGoogKey} and ${fakeOpenAiKey} and Bearer supersecretbearer12345`,
    nested: { x_jike_access_token: 'jike-secret-jwt' },
  }) as Record<string, unknown>;

  const serialized = JSON.stringify(sanitized);
  assert.equal(serialized.includes(fakeGoogKey), false);
  assert.equal(serialized.includes(fakeOpenAiKey), false);
  assert.equal(serialized.includes('supersecretbearer12345'), false);
  assert.equal(serialized.includes('jike-secret-jwt'), false);
  assert.equal(sanitized.apiKey, '[REDACTED]');
  assert.equal(sanitized.ct0, '[REDACTED]');
  assert.equal(sanitized.sub, '[REDACTED]');

  const report = buildConsoleDiagnosticReport(
    {
      ...DEFAULT_POLICY_CONFIG,
      debugMode: true,
      decisionProvider: {
        ...DEFAULT_POLICY_CONFIG.decisionProvider,
        providers: {
          ...DEFAULT_POLICY_CONFIG.decisionProvider.providers,
          gemini: {
            ...DEFAULT_POLICY_CONFIG.decisionProvider.providers.gemini,
            apiKey: fakeGoogKey,
          },
        },
      },
    },
    [],
  );
  const reportText = JSON.stringify(report);
  assert.equal(reportText.includes(fakeGoogKey), false);
  assert.ok(reportText.includes('"debugMode":true'));
});

test('Gemini Decision defaults to Decision 2 and falls back to Decision 1 on quota or unavailable errors', () => {
  assert.equal(GEMINI_DECISION_PRIMARY_MODEL, 'gemini-decision-2');
  assert.equal(GEMINI_DECISION_FALLBACK_MODEL, 'gemini-decision-1');
  assert.equal(DEFAULT_DECISION_PROVIDERS.providers.gemini.model, 'gemini-decision-2');

  assert.deepEqual(resolveGeminiDecisionModelChain('gemini-decision-2'), [
    'gemini-decision-2',
    'gemini-decision-1',
  ]);
  assert.deepEqual(resolveGeminiDecisionModelChain('gemini-decision'), [
    'gemini-decision-2',
    'gemini-decision-1',
  ]);
  assert.deepEqual(resolveGeminiDecisionModelChain(''), [
    'gemini-decision-2',
    'gemini-decision-1',
  ]);
  assert.deepEqual(resolveGeminiDecisionModelChain('gemini-decision-2', true), [
    'gemini-decision-1',
  ]);
  assert.deepEqual(resolveGeminiDecisionModelChain('gemini-decision-1'), [
    'gemini-decision-1',
  ]);

  assert.equal(isGeminiQuotaExhaustedError(429, ''), true);
  assert.equal(isGeminiQuotaExhaustedError(400, 'Quota exceeded for model', 'RESOURCE_EXHAUSTED'), true);
  assert.equal(isGeminiQuotaExhaustedError(401, 'Invalid API key', 'UNAUTHENTICATED'), false);

  assert.equal(shouldFallbackGeminiDecisionModel(429, 'Too many requests'), true);
  assert.equal(shouldFallbackGeminiDecisionModel(404, 'models/gemini-decision-2 is not found', 'NOT_FOUND'), true);
  assert.equal(shouldFallbackGeminiDecisionModel(401, 'API key not valid', 'INVALID_ARGUMENT'), false);
});

test('buildNormalizedWhitelistSet and isUserWhitelisted preserve exact normalization with arrays and Sets', () => {
  const rawWhitelist = ['  @Alice_Dev  ', '', '   ', 'UID_9900', '@Bob'];
  const set = buildNormalizedWhitelistSet(rawWhitelist);
  assert.deepEqual(Array.from(set).sort(), ['alice_dev', 'bob', 'uid_9900']);
  assert.equal(buildNormalizedWhitelistSet(set), set, 'Passing a Set should return it without rebuilding');

  const cases: Array<{ comment: { authorName: string; authorUid: string }; expected: boolean }> = [
    { comment: { authorName: '@alice_dev', authorUid: '' }, expected: true },
    { comment: { authorName: '  ALICE_DEV ', authorUid: '123' }, expected: true },
    { comment: { authorName: 'OtherUser', authorUid: '  uid_9900 ' }, expected: true },
    { comment: { authorName: 'Bob', authorUid: '' }, expected: true },
    { comment: { authorName: '', authorUid: '' }, expected: false },
    { comment: { authorName: 'Stranger', authorUid: '7777' }, expected: false },
  ];

  for (const { comment, expected } of cases) {
    assert.equal(isUserWhitelisted(comment, rawWhitelist), expected);
    assert.equal(isUserWhitelisted(comment, set), expected);
  }
});

test('buildPotentialTrollList uses prebuilt whitelist Set and outperforms naive O(H*W) scan on 2000 records x 200 whitelist', () => {
  const whitelistUsers = Array.from({ length: 200 }, (_, i) => `  @SafeFriend_${i}  `);
  const records: WeiboCommentItem[] = Array.from({ length: 2000 }, (_, i) => {
    const isSafe = i % 10 === 0;
    const authorIndex = isSafe ? (i / 10) % 200 : i % 300;
    return {
      id: `rec_${i}`,
      platform: i % 2 === 0 ? 'weibo' : 'x',
      authorName: isSafe ? `SafeFriend_${authorIndex}` : `TrollAuthor_${authorIndex}`,
      authorUid: isSafe ? `safe_uid_${authorIndex}` : `troll_uid_${authorIndex}`,
      text: `malicious comment #${i}`,
      postExcerpt: 'demo post',
      sourceLabel: '评论',
      createdAt: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
      status: i % 3 === 0 ? 'deleted' : 'hidden',
      decision: {
        isUnfriendlyProb: 0.91,
        noulConfidence: 0.9,
        category: 'insult_abuse',
        categoryConfidence: 0.88,
        hostilityScore: 2.3,
        hostilityConfidence: 0.85,
        categoryProbabilities: {
          friendly: 0.05,
          nitpicking: 0.02,
          rhetorical_attack: 0.01,
          provocation: 0.01,
          insult_abuse: 0.9,
          sarcasm_mockery: 0.01,
          other: 0,
        },
        hostilityProbabilities: { '0': 0.02, '1': 0.08, '2': 0.5, '3': 0.4 },
        hostilityLegend: {},
        latencyMs: 50,
        outputTokens: 0,
        model: 'gemini-decision-2',
        evaluatedAt: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
      },
    };
  });

  const policy = {
    autoWhitelistSelf: true,
    selfAccounts: DEFAULT_POLICY_CONFIG.selfAccounts,
    whitelistUsers,
  };

  // Naive O(H * W) whitelist check reference across the same 2000 records
  const naiveStart = performance.now();
  let naiveWhitelistedCount = 0;
  for (const item of records) {
    const normalized = whitelistUsers
      .map((entry) => entry.trim().replace(/^@/, '').toLowerCase())
      .filter(Boolean);
    const name = item.authorName.trim().replace(/^@/, '').toLowerCase();
    const uid = item.authorUid.trim().toLowerCase();
    if (normalized.includes(name) || (uid.length > 0 && normalized.includes(uid))) {
      naiveWhitelistedCount += 1;
    }
  }
  const naiveMs = performance.now() - naiveStart;

  const optStart = performance.now();
  const trolls = buildPotentialTrollList(records, policy);
  const optMs = performance.now() - optStart;

  console.log(
    `[benchmark:policy.buildPotentialTrollList] 2000x200 naiveWhitelistOnly=${naiveMs.toFixed(2)}ms | buildPotentialTrollList=${optMs.toFixed(2)}ms | speedup=${(naiveMs / Math.max(optMs, 0.01)).toFixed(1)}x`,
  );

  assert.equal(naiveWhitelistedCount, 200);
  assert.ok(trolls.length > 0);
  for (const t of trolls) {
    assert.equal(
      t.authorName.startsWith('SafeFriend_'),
      false,
      'Whitelisted authors must be excluded from potential trolls',
    );
  }
  assert.ok(
    optMs < naiveMs,
    `Expected optimized buildPotentialTrollList (${optMs.toFixed(2)}ms) to be faster than naive O(H*W) scan (${naiveMs.toFixed(2)}ms)`,
  );
});




