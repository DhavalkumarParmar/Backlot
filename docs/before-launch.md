# Before you make this public

Checked on 24 December 2026. These are decisions for the owner, not code problems.

## 1. The name
YouTube's branding guidelines don't allow "YouTube", "YT" or a variant in an app's name. "A toolkit
for YouTube creators" is fine as a description. The app shows a working name, Backlot, which hasn't
been checked for trademarks. Still to rename once you choose: the repository, and the file
`Start YT Toolkit.command`.
<https://developers.google.com/youtube/terms/branding-guidelines>

## 2. Reading channels without a key (yt-dlp)
YouTube's developer policies don't allow API apps to scrape YouTube or use scraped data. With a key,
every research tool reads channels through the official API. yt-dlp is used without a key, in
Channel videos, and as a fallback for old-style channel links. The options:
- **Official API only.** The safest choice. Everyone needs a free key before research works.
- **Keep both.** Easier to start with, but it carries the risk that YouTube objects.
<https://developers.google.com/youtube/terms/developer-policies>

## 3. Our own scores
By default YouTube doesn't let API apps create new metrics that replace its data. Outlier,
opportunity and similar scores may need an application for analytics use. The page always shows the
real views beside a score and explains the maths, but that doesn't replace approval.
<https://developers.google.com/youtube/terms/derived-metrics-policy>

## 4. A license
The repository has none yet, so legally nobody else may reuse the code. MIT lets anyone do nearly
anything. AGPL makes people who run a changed version as a service share their changes.

## 5. One live check
The tools that need a key were tested against a stand-in for YouTube's API, not the real one. Add a
key and try one topic search, one keyword score and one comment read.
