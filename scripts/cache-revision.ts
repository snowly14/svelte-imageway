/**
 * The 3.1.9 processing tree differs from 3.1.8 only by avoiding an unused
 * preview clone. Its validation, output and cached metadata are equivalent.
 * Match the entire processing-source SHA-256, not a version or prefix: any
 * other source change automatically gets its own cache revision.
 * The November tree also preserves valid Node outputs. Its Edge cache uses a
 * new policy-bound namespace, so no legacy Edge response can be reused.
 * The ownership-only processor fix preserves encoded/cache payloads too; its
 * exact tree is reviewed separately. Unknown implementations still invalidate.
 * Paired Rust coefficients preserve each arithmetic bit and cached preview;
 * their exact tree has independent output/metadata/upgrade proofs too.
 * Cold-only build warmup changes scheduling and private replies, not cached
 * outputs or policy. Its exact tree is covered by the same review gates.
 */
const reviewedImplementations = new Set([
  'e3c96d43f9d137a68e28d89852216013ea7cb0f1868dc184df2a4331b380b03a',
  '12aa23a1e998811a0e5e7d70960fa6375af644312e826115ab19b54970cbcc94',
  '84531aaeb408bb5da5f6c6932bfc545d46670e64d691ef40680e11f09b9d95ef',
  '925a9561b56a17bed7f82a3e1714751dbdcfde9b83c4b1e2b895b72de9af886d',
  'a78dd8920879b5d7e76618ac2176b08deb5cb415bab578fa66d721799da22578',
]);
const compatibleRevision = 'b20ae906366d6af637b09e1d0f745f64638c030dfb49e3f5efab67454b7ad77f';
export function cacheRevision(implementation: string): string {
  return reviewedImplementations.has(implementation) ? compatibleRevision : implementation;
}
